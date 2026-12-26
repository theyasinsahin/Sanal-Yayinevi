import 'dart:convert';

import 'package:betik/core/app_services.dart';
import 'package:betik/core/auth/auth_controller.dart';
import 'package:betik/core/auth/session.dart';
import 'package:betik/core/config/app_config.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/network/subscription_client.dart';
import 'package:betik/core/theme/app_theme.dart';
import 'package:betik/core/widgets/moderation.dart';
import 'package:betik/core/widgets/ui.dart';
import 'package:betik/features/book/comments.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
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

String _token() {
  String part(Object value) => base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
  final expires = DateTime.now().add(const Duration(days: 1)).millisecondsSinceEpoch ~/ 1000;
  return '${part({'alg': 'none'})}.${part({'exp': expires})}.x';
}

typedef _Answer = Map<String, dynamic> Function(Map<String, dynamic> variables);

const _me = {
  'data': {
    'me': {'id': 'me', 'username': 'okur', 'fullName': 'Okur', 'email': '', 'role': 'USER'},
  },
};

typedef _Call = ({String query, Map<String, dynamic> variables});

/// Answers by operation name; every request is kept in [calls].
class _Backend {
  _Backend(Map<String, _Answer> answers) : answers = {'Me': (_) => _me, ...answers};
  final Map<String, _Answer> answers;
  final calls = <_Call>[];
  final authenticated = <String>[];

  Iterable<_Call> of(String operation) => calls.where((call) => call.query.contains(' $operation('));

  late final client = MockClient((request) async {
    final body = jsonDecode(request.body) as Map<String, dynamic>;
    final call = (query: body['query'] as String, variables: Map<String, dynamic>.from(body['variables'] as Map? ?? {}));
    calls.add(call);
    if (request.headers.containsKey('authorization')) authenticated.add(call.query);
    final name = RegExp(r'(?:query|mutation)\s+(\w+)').firstMatch(call.query)?.group(1);
    final answer = answers[name]?.call(call.variables) ?? {'data': <String, dynamic>{}};
    return http.Response.bytes(utf8.encode(jsonEncode(answer)), 200, headers: {'content-type': 'application/json'});
  });
}

Map<String, dynamic> _error(String code, String message) => {
  'data': null,
  'errors': [
    {
      'message': message,
      'extensions': {'code': code},
    },
  ],
};

Future<void> _open(WidgetTester tester, _Backend backend, Widget child, {bool signedIn = true}) async {
  tester.view.physicalSize = const Size(400, 900);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final session = signedIn
      ? Session(_token(), const SessionUser(id: 'me', username: 'okur', fullName: 'Okur', email: '', role: 'USER'))
      : null;
  final services = (await tester.runAsync(() async {
    return AppServices.create(
      config: _config,
      sessionStore: MemorySessionStore(session),
      localStore: MemoryLocalStore(),
      api: GraphQLClient(endpoint: 'http://test', readToken: () => session?.token, httpClient: backend.client),
      subscriptions: SubscriptionClient(url: '', readToken: () => null),
      appVersion: '',
    );
  }))!;
  expect(services.auth.isSignedIn, signedIn);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        Provider<AppServices>.value(value: services),
        ChangeNotifierProvider<AuthController>.value(value: services.auth),
      ],
      child: MaterialApp.router(
        theme: buildBetikTheme(),
        routerConfig: GoRouter(
          routes: [
            GoRoute(
              path: '/',
              builder: (_, _) => Scaffold(body: SingleChildScrollView(child: child)),
            ),
          ],
        ),
      ),
    ),
  );
  await _settle(tester);
}

Future<void> _settle(WidgetTester tester) async {
  await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40)));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
}

Map<String, dynamic> _comment(String id, String userId, {bool underReview = false}) => {
  'id': id,
  'content': 'Yorum $id',
  'date': '2026-12-20T10:00:00.000Z',
  'parentId': null,
  'likedBy': <String>[],
  'underReview': underReview,
  'userId': {'id': userId, 'username': userId, 'fullName': userId, 'profilePicture': null},
};

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  testWidgets('a report needs a reason, sends it with the note and thanks the reporter', (tester) async {
    final backend = _Backend({
      'ReportContent': (_) => {
        'data': {
          'reportContent': {'alreadyReported': false},
        },
      },
    });
    await _open(tester, backend, const ReportButton(type: 'MESSAGE', id: 'm1', ownerId: 'other'));
    await tester.tap(find.byTooltip('Şikayet et'));
    await tester.pumpAndSettle();
    expect(find.text('Mesaj için şikayet'), findsOneWidget);
    expect(find.textContaining('Konuşmanın geri kalanı incelenmez'), findsOneWidget);

    await tester.tap(find.text('ŞİKAYETİ GÖNDER'));
    await tester.pumpAndSettle();
    expect(find.text('Lütfen bir neden seç.'), findsOneWidget);
    expect(backend.of('ReportContent'), isEmpty);

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Şiddet veya tehdit').last);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), ' beni tehdit etti ');
    await tester.tap(find.text('ŞİKAYETİ GÖNDER'));
    await _settle(tester);
    expect(backend.of('ReportContent').single.variables, {
      'targetType': 'MESSAGE',
      'targetId': 'm1',
      'reason': 'VIOLENCE',
      'note': 'beni tehdit etti',
    });
    expect(find.text('Mesaj için şikayet'), findsNothing);
    expect(find.text('Teşekkürler, bildirimin ekibimize ulaştı.'), findsOneWidget);
    await tester.pumpAndSettle(const Duration(seconds: 6));
  });

  testWidgets('a refused report keeps the form open with the reason', (tester) async {
    final backend = _Backend({'ReportContent': (_) => _error('BAD_USER_INPUT', 'Bu içerik artık yayında değil.')});
    await _open(tester, backend, const ReportButton(type: 'QUOTE', id: 'q1'));
    await tester.tap(find.byTooltip('Şikayet et'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Telif hakkı ihlali').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('ŞİKAYETİ GÖNDER'));
    await _settle(tester);
    expect(find.text('Alıntı için şikayet'), findsOneWidget);
    expect(find.text('Bu içerik artık yayında değil.'), findsOneWidget);
  });

  testWidgets('a guest is asked to sign up instead', (tester) async {
    final backend = _Backend({});
    await _open(tester, backend, const ReportButton(type: 'PROFILE', id: 'u1', ownerId: 'u1'), signedIn: false);
    await tester.tap(find.byTooltip('Şikayet et'));
    await tester.pumpAndSettle();
    expect(find.text('Bildirimin bize ulaşsın'), findsOneWidget);
    expect(find.text('Profil için şikayet'), findsNothing);
  });

  testWidgets('comments: others can be reported, a held own comment says so', (tester) async {
    final backend = _Backend({
      'GetCommentsByBookId': (_) => {
        'data': {
          'getCommentsByBookId': [_comment('a', 'other'), _comment('b', 'me', underReview: true)],
        },
      },
    });
    await _open(tester, backend, const CommentsSection(bookId: 'b1', bookTitle: 'Kitap'));
    expect(find.text('Yorum b'), findsOneWidget);
    expect(find.byTooltip('Şikayet et'), findsOneWidget);
    expect(find.textContaining('İncelemede'), findsOneWidget);
    // An anonymous request would hide the writer's own held comment.
    expect(backend.authenticated.where((query) => query.contains('GetCommentsByBookId')), isNotEmpty);
  });

  group('personal data in a text', () {
    const document =
        r'mutation AddThing($content: String!, $maskPersonalInfo: Boolean) { addThing(content: $content, maskPersonalInfo: $maskPersonalInfo) { id } }';
    const warning = 'Metninde bir telefon numarası var.';

    Future<_Backend> publish(WidgetTester tester, String choice) async {
      final backend = _Backend({
        'AddThing': (variables) => variables['maskPersonalInfo'] == true
            ? {
                'data': {
                  'addThing': {'id': 't'},
                },
              }
            : _error('PERSONAL_INFO_CONFIRM', warning),
      });
      await _open(
        tester,
        backend,
        Builder(
          builder: (context) => TextButton(
            onPressed: () async {
              try {
                await runPublishing(context, document, variables: {'content': 'metin'});
                if (context.mounted) showToast(context, 'yayımlandı');
              } on Exception {
                if (context.mounted) showToast(context, 'taslak duruyor');
              }
            },
            child: const Text('Gönder'),
          ),
        ),
      );
      await tester.tap(find.text('Gönder'));
      await _settle(tester);
      expect(find.text(warning), findsOneWidget);
      await tester.tap(find.text(choice));
      await _settle(tester);
      return backend;
    }

    testWidgets('is hidden when the writer agrees', (tester) async {
      final backend = await publish(tester, 'GİZLEYEREK YAYIMLA');
      expect(backend.of('AddThing').map((call) => call.variables['maskPersonalInfo']), [null, true]);
      expect(find.text('yayımlandı'), findsOneWidget);
      await tester.pumpAndSettle(const Duration(seconds: 6));
    });

    testWidgets('is never sent again when the writer wants to edit', (tester) async {
      final backend = await publish(tester, 'Metni düzenle');
      expect(backend.of('AddThing'), hasLength(1));
      expect(find.text('taslak duruyor'), findsOneWidget);
      await tester.pumpAndSettle(const Duration(seconds: 6));
    });
  });
}
