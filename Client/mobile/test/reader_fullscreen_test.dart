import 'dart:convert';

import 'package:betik/core/app_services.dart';
import 'package:betik/core/auth/auth_controller.dart';
import 'package:betik/core/auth/session.dart';
import 'package:betik/core/config/app_config.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/network/subscription_client.dart';
import 'package:betik/core/theme/app_theme.dart';
import 'package:betik/features/reader/reader_chrome.dart';
import 'package:betik/features/reader/reader_screen.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

const _config = AppConfig(
  apiUrl: 'http://test',
  wsUrl: '',
  webUrl: 'http://web.test',
  cloudinaryCloudName: '',
  cloudinaryUploadPreset: '',
  googleServerClientId: '',
  googleIosClientId: '',
);

/// Records `SystemChrome` calls and the iOS home-indicator channel.
class _Chrome {
  final calls = <String>[];

  void install() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'SystemChrome.setEnabledSystemUIMode') calls.add('mode:${call.arguments}');
      if (call.method == 'SystemChrome.setEnabledSystemUIOverlays') calls.add('overlays:${(call.arguments as List).length}');
      return null;
    });
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(const MethodChannel('betik/reader_chrome'), (
      call,
    ) async {
      calls.add('homeIndicatorHidden:${call.arguments}');
      return null;
    });
  }

  void uninstall() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      const MethodChannel('betik/reader_chrome'),
      null,
    );
  }
}

Future<AppServices> _services(http.Client client, LocalStore store) async {
  final auth = AuthController(store: MemorySessionStore(), revalidateEvery: Duration.zero);
  return AppServices.create(
    config: _config,
    sessionStore: MemorySessionStore(),
    localStore: store,
    api: GraphQLClient(endpoint: 'http://test', readToken: () => auth.token, httpClient: client),
    subscriptions: SubscriptionClient(url: '', readToken: () => null),
  );
}

http.Client _api() => MockClient((request) async {
  final query = (jsonDecode(request.body) as Map)['query'] as String;
  Object data = {};
  if (query.contains('GetBookReaderData')) {
    data = {
      'getBookById': {
        'id': 'b1',
        'title': 'Sisin Ardındaki Liman',
        'kind': 'DIGITAL',
        'status': 'WRITING',
        'digitalStatus': 'PUBLISHED',
        'authorId': 'a1',
        'author': {'id': 'a1', 'username': 'yazar', 'fullName': 'Yazar'},
        'chapters': [
          {
            'id': 'c1',
            'title': 'Birinci bölüm',
            'pageCount': 1,
            'wordCount': 5,
            'isHidden': false,
            'canReadContent': true,
            'accessStatus': 'READABLE',
          },
        ],
      },
    };
  } else if (query.contains('GetReadingChapter')) {
    data = {
      'getReadingChapter': {
        'id': 'c1',
        'title': 'Birinci bölüm',
        'content': '<p>Sis kalktığında liman yeniden göründü.</p>',
        'isHidden': false,
        'canReadContent': true,
        'accessStatus': 'READABLE',
        'wordCount': 5,
        'pageCount': 1,
      },
    };
  }
  return http.Response.bytes(utf8.encode(jsonEncode({'data': data})), 200, headers: {'content-type': 'application/json'});
});

Widget _app(AppServices services, Widget home) => MultiProvider(
  providers: [
    Provider<AppServices>.value(value: services),
    ChangeNotifierProvider<AuthController>.value(value: services.auth),
    ChangeNotifierProvider<ReadingPreferences>.value(value: services.readingPreferences),
  ],
  child: MaterialApp.router(
    theme: buildBetikTheme(),
    routerConfig: GoRouter(
      observers: [readerRouteObserver],
      routes: [
        GoRoute(path: '/', builder: (_, _) => home),
        GoRoute(
          path: '/login',
          builder: (_, _) => const Scaffold(body: Text('LOGIN')),
        ),
      ],
    ),
  ),
);

/// A tap that stays put for [hold] (pointer events carry their own clock, so
/// the press length is stated explicitly). Waits out the double-tap window
/// afterwards so the next press is not read as a double tap.
Future<void> _press(WidgetTester tester, Offset at, {Duration hold = const Duration(milliseconds: 60), Offset move = Offset.zero}) async {
  final gesture = await tester.createGesture();
  await gesture.down(at, timeStamp: Duration.zero);
  await tester.pump(hold);
  if (move != Offset.zero) await gesture.moveBy(move, timeStamp: hold);
  await gesture.up(timeStamp: hold);
  await tester.pump(const Duration(milliseconds: 600));
}

void main() {
  late _Chrome chrome;
  setUp(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    chrome = _Chrome()..install();
  });
  tearDown(() => chrome.uninstall());

  group('setReaderFullscreen', () {
    test('Android hides the system bars (sticky) and restores them', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      await setReaderFullscreen(true);
      expect(chrome.calls, ['mode:SystemUiMode.immersiveSticky']);
      chrome.calls.clear();
      await setReaderFullscreen(false);
      expect(chrome.calls.single, startsWith('overlays:'), reason: 'all overlays are shown again');
    });

    test('iOS hides the status bar with no overlays and also asks for the home indicator to hide', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      await setReaderFullscreen(true);
      expect(chrome.calls, ['overlays:0', 'homeIndicatorHidden:true']);
      chrome.calls.clear();
      await setReaderFullscreen(false);
      expect(chrome.calls, ['overlays:2', 'homeIndicatorHidden:false']);
    });

    test('a native shell without the channel only loses the home indicator, not the status bar', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
        const MethodChannel('betik/reader_chrome'),
        null,
      );
      await expectLater(setReaderFullscreen(true), completes);
      expect(chrome.calls, ['overlays:0']);
    });
  });

  test('the fullscreen choice is remembered with the same key as the website', () async {
    final store = MemoryLocalStore();
    final preferences = ReadingPreferences(store);
    expect(preferences.immersive, isFalse);
    var notified = 0;
    preferences.addListener(() => notified++);
    await preferences.setImmersive(true);
    expect(store.getString('app_reader_immersive'), '1');
    expect(notified, 1);
    await preferences.setImmersive(true);
    expect(notified, 1, reason: 'an unchanged value does not notify');
    expect(ReadingPreferences(store).immersive, isTrue);
    await preferences.setImmersive(false);
    expect(ReadingPreferences(store).immersive, isFalse);
  });

  group('ReaderTapZone', () {
    Future<(List<String>, bool Function())> pump(WidgetTester tester, {bool enabled = true}) async {
      final log = <String>[];
      var selection = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ReaderChromeScope(
              onTap: enabled ? () => log.add('toggle') : null,
              hasSelection: () => selection,
              child: ListView(
                children: [
                  const ReaderTapZone(
                    child: SizedBox(height: 200, child: SelectionArea(child: Text('Okunan metin'))),
                  ),
                  OutlinedButton(onPressed: () => log.add('button'), child: const Text('PAYLAŞ')),
                  const SizedBox(height: 1500),
                ],
              ),
            ),
          ),
        ),
      );
      return (log, () => selection = true);
    }

    testWidgets('a short, still tap on the text toggles even though the text is selectable', (tester) async {
      final (log, _) = await pump(tester);
      await _press(tester, tester.getCenter(find.text('Okunan metin')));
      expect(log, ['toggle']);
    });

    testWidgets('buttons outside the zone keep their own tap and never toggle', (tester) async {
      final (log, _) = await pump(tester);
      await tester.tap(find.text('PAYLAŞ'));
      await tester.pump(const Duration(milliseconds: 50));
      expect(log, ['button']);
    });

    testWidgets('scrolling, long presses and selection taps do not toggle', (tester) async {
      final (log, select) = await pump(tester);
      final text = tester.getCenter(find.text('Okunan metin'));
      await _press(tester, text, move: const Offset(0, -80));
      await _press(tester, text, hold: const Duration(milliseconds: 900));
      expect(log, isEmpty);
      select();
      await _press(tester, text);
      expect(log, isEmpty, reason: 'the tap that ends a selection belongs to the selection');
    });

    testWidgets('does nothing when the reader is not fullscreen', (tester) async {
      final (log, _) = await pump(tester, enabled: false);
      await _press(tester, tester.getCenter(find.text('Okunan metin')));
      expect(log, isEmpty);
    });
  });

  group('ReaderScreen fullscreen', () {
    Future<(AppServices, MemoryLocalStore)> open(WidgetTester tester, {bool remembered = false}) async {
      final store = MemoryLocalStore();
      if (remembered) store.values[ReadingPreferences.immersiveKey] = '1';
      final services = (await tester.runAsync(() => _services(_api(), store)))!;
      await tester.pumpWidget(_app(services, const ReaderScreen(bookId: 'b1')));
      for (var i = 0; i < 6; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      return (services, store);
    }

    testWidgets('the toolbar button hides the app bar and system bars, a tap on the text brings the toolbar back', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final (services, store) = await open(tester);
      expect(find.byType(AppBar), findsOneWidget);
      expect(find.byTooltip('Tam ekran'), findsOneWidget);
      expect(chrome.calls, isEmpty);

      await tester.tap(find.byTooltip('Tam ekran'));
      await tester.pump(const Duration(milliseconds: 100));
      expect(services.readingPreferences.immersive, isTrue);
      expect(store.getString('app_reader_immersive'), '1');
      expect(find.byType(AppBar), findsNothing);
      expect(chrome.calls, ['mode:SystemUiMode.immersiveSticky']);
      expect(find.text('Sis kalktığında liman yeniden göründü.'), findsOneWidget);

      await _press(tester, tester.getCenter(find.textContaining('Sis kalktığında')));
      expect(find.byType(AppBar), findsOneWidget);
      expect(find.byTooltip('Tam ekrandan çık'), findsOneWidget);

      await _press(tester, tester.getCenter(find.textContaining('Sis kalktığında')));
      expect(find.byType(AppBar), findsNothing, reason: 'a second tap hides it again');

      await _press(tester, tester.getCenter(find.textContaining('Sis kalktığında')));
      chrome.calls.clear();
      await tester.tap(find.byTooltip('Tam ekrandan çık'));
      await tester.pump(const Duration(milliseconds: 100));
      expect(services.readingPreferences.immersive, isFalse);
      expect(find.byType(AppBar), findsOneWidget);
      expect(chrome.calls.single, startsWith('overlays:'));
    });

    testWidgets('a remembered choice opens the reader fullscreen, and back shows the toolbar before leaving', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      await open(tester, remembered: true);
      expect(find.byType(AppBar), findsNothing);
      expect(chrome.calls, ['mode:SystemUiMode.immersiveSticky']);
      await tester.binding.handlePopRoute();
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.byType(AppBar), findsOneWidget, reason: 'the first back press only reveals the toolbar');
    });

    testWidgets('leaving the reader restores the system bars but keeps the choice', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final (services, _) = await open(tester, remembered: true);
      chrome.calls.clear();
      await tester.pumpWidget(const SizedBox());
      expect(chrome.calls.single, startsWith('overlays:'));
      expect(services.readingPreferences.immersive, isTrue);
    });
  });
}
