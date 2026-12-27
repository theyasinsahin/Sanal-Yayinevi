import 'dart:io';

import 'package:betik/core/network/api_error.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/offline_library.dart';
import 'package:betik/features/reader/offline_screens.dart';
import 'package:betik/features/reader/reader_look.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

late Directory _folder;
late DateTime _now;

Map<String, dynamic> _book(String id, {String version = 'v1'}) => {
  'data': {
    'offlineBook': {
      'bookId': id,
      'title': 'Fener $id',
      'authorName': 'Ada Yazar',
      'imageUrl': null,
      'version': version,
      'expiresAt': _now.add(const Duration(days: 30)).toIso8601String(),
      'chapters': [
        {'id': 'c1', 'title': 'Liman', 'content': '<p>Deniz sustu.</p>'},
        {'id': 'c2', 'title': 'Açık deniz', 'content': '<p>Rüzgâr döndü.</p>'},
      ],
    },
  },
};
Map<String, dynamic> _checkIn(Map<String, String> versions) => {
  'data': {
    'offlineCheckIn': {
      'expiresAt': _now.add(const Duration(days: 30)).toIso8601String(),
      'books': [
        for (final entry in versions.entries) {'bookId': entry.key, 'version': entry.value},
      ],
    },
  },
};
final _locked = fakeError('ENTITLEMENT_REQUIRED', 'Okur paketi gerekir.');

OfflineLibrary _library(FakeBackend backend) => OfflineLibrary(
  api: GraphQLClient(endpoint: 'http://test', readToken: () => 'token', httpClient: backend.client),
  directory: () async => Directory('${_folder.path}/offline'),
  now: () => _now,
);
List<String> _files() {
  final folder = Directory('${_folder.path}/offline');
  return folder.existsSync() ? (folder.listSync().map((file) => file.uri.pathSegments.last).toList()..sort()) : [];
}

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));
  setUp(() {
    _folder = Directory.systemTemp.createTempSync('betik-offline');
    _now = DateTime.utc(2026, 12, 27, 9);
  });
  tearDown(() => _folder.deleteSync(recursive: true));

  group('the kept books', () {
    test('are read again after a restart, without a connection', () async {
      final library = _library(FakeBackend({'OfflineBook': (variables) => _book(variables['bookId'] as String)}));
      await library.onSession(userId: 'me', ranOut: false);
      await library.save('b1');
      final later = _library(FakeBackend({}));
      await later.open();
      expect(later.books.single.title, 'Fener b1');
      expect((await later.read('b1'))!.map((chapter) => chapter.title), ['Liman', 'Açık deniz']);
    });

    test('are erased when the 30 days are over or the clock is turned back', () async {
      final backend = FakeBackend({'OfflineBook': (_) => _book('b1')});
      for (final days in [31, -3]) {
        final library = _library(backend);
        await library.onSession(userId: 'me', ranOut: false);
        await library.save('b1');
        final saved = _now;
        _now = saved.add(Duration(days: days));
        expect(await library.read('b1'), isNull);
        expect(_files().where((name) => name.startsWith('book-')), isEmpty);
        _now = saved;
      }
    });

    test('stay while the session only ran out, and go with signing out or another account', () async {
      final backend = FakeBackend({
        'OfflineBook': (_) => _book('b1'),
        'OfflineCheckIn': (_) => _checkIn({'b1': 'v1'}),
      });
      final library = _library(backend);
      await library.onSession(userId: 'me', ranOut: false);
      await library.save('b1');
      await library.onSession(userId: null, ranOut: true);
      await library.onSession(userId: 'me', ranOut: false);
      expect(library.has('b1'), isTrue);
      await library.onSession(userId: null, ranOut: false);
      expect(library.books, isEmpty);
      expect(_files(), isEmpty);
      await library.onSession(userId: 'me', ranOut: false);
      await library.save('b1');
      await library.onSession(userId: 'someone-else', ranOut: false);
      expect(_files(), isEmpty);
    });

    test('are erased when the right is gone, and can be taken again when it is back', () async {
      var open = true;
      final library = _library(
        FakeBackend({
          'OfflineBook': (_) => _book('b1'),
          'OfflineCheckIn': (_) => open ? _checkIn({'b1': 'v1'}) : _locked,
        }),
      );
      await library.onSession(userId: 'me', ranOut: false);
      await library.save('b1');
      open = false;
      await library.checkIn();
      expect(_files(), isEmpty);
      await library.save('b1');
      expect(library.has('b1'), isTrue);
    });

    test('a check-in extends the time, drops closed books and refreshes changed ones', () async {
      final backend = FakeBackend({
        'OfflineBook': (variables) => _book(variables['bookId'] as String, version: _now.day == 27 ? 'v1' : 'v2'),
        'OfflineCheckIn': (_) => _checkIn({'b1': 'v2'}),
      });
      final library = _library(backend);
      await library.onSession(userId: 'me', ranOut: false);
      await library.save('b1');
      await library.save('b2');
      _now = _now.add(const Duration(days: 20));
      await library.checkIn();
      expect(library.books.single.id, 'b1');
      expect(library.books.single.version, 'v2');
      expect(library.books.single.expiresAt, _now.add(const Duration(days: 30)));
      expect(_files(), ['book-b1.json', 'index.json']);
    });

    test('an answer that comes after the erase brings nothing back', () async {
      final library = _library(FakeBackend({'OfflineBook': (_) => _book('b1')}));
      await library.onSession(userId: 'me', ranOut: false);
      final download = library.save('b1');
      await library.eraseAll();
      await download;
      expect(library.books, isEmpty);
      expect(_files(), isEmpty);
    });

    test('are ten at most, and an id never leaves the folder', () async {
      final library = _library(FakeBackend({'OfflineBook': (variables) => _book(variables['bookId'] as String)}));
      await library.onSession(userId: 'me', ranOut: false);
      for (var i = 0; i < 9; i++) {
        await library.save('b$i');
      }
      await library.save('../../x');
      await expectLater(library.save('b10'), throwsA(isA<ApiException>()));
      expect(_files().where((name) => name.startsWith('book-')).length, 10);
      expect(await library.read('../../x'), isNotNull);
    });
  });

  testWidgets('reading a copy asks the server for nothing, so it earns no points', (tester) async {
    final backend = FakeBackend({
      'OfflineBook': (_) => _book('b1'),
      'OfflineCheckIn': (_) => _checkIn({'b1': 'v1'}),
    });
    await openWidget(
      tester,
      backend,
      const SizedBox(height: 800, child: OfflineReaderScreen(bookId: 'b1')),
      offline: () async {
        final library = _library(backend);
        await library.onSession(userId: 'me', ranOut: false);
        await library.save('b1');
        return library;
      },
    );
    // Every step of the file work needs a turn of the real clock.
    for (var i = 0; i < 8 && find.text('SONRAKİ BÖLÜM').evaluate().isEmpty; i++) {
      await settle(tester);
    }
    backend.calls.clear();
    expect(find.textContaining('Deniz sustu.', findRichText: true), findsOneWidget);
    await tester.tap(find.text('SONRAKİ BÖLÜM'));
    await settle(tester);
    expect(find.textContaining('Rüzgâr döndü.', findRichText: true), findsOneWidget);
    expect(backend.calls, isEmpty);
  });

  testWidgets('the download button names the missing right without a price or a way to buy', (tester) async {
    await openWidget(
      tester,
      FakeBackend({'OfflineBook': (_) => _locked}),
      const OfflineBookButton(bookId: 'b1'),
      offline: () async => _library(FakeBackend({'OfflineBook': (_) => _locked})),
    );
    await tester.tap(find.text('ÇEVRİMDIŞI OKUMAK İÇİN İNDİR'));
    await settle(tester);
    expect(find.text(ApiException.lockedMessage), findsOneWidget);
    expect(find.textContaining('paket'), findsNothing);
  });

  testWidgets('a look is on the page at once and goes back when it cannot be saved', (tester) async {
    final shown = <ReaderLook>[];
    final backend = FakeBackend({
      'UpdateReaderAppearance': (variables) => (variables['appearance'] as Map)['background'] == 'NIGHT'
          ? fakeError('BAD_USER_INPUT', 'Olmadı.')
          : {'data': <String, dynamic>{}},
    });
    await openWidget(
      tester,
      backend,
      Builder(
        builder: (context) => TextButton(
          onPressed: () => showReaderLookSheet(context, look: const ReaderLook(), onChanged: shown.add),
          child: const Text('aç'),
        ),
      ),
    );
    await tester.tap(find.text('aç'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sepya'));
    await settle(tester);
    expect(shown.last.background, 'SEPIA');
    expect(backend.calls.last.variables['appearance'], {
      'background': 'SEPIA',
      'font': 'BASKERVILLE',
      'spacing': 'NORMAL',
      'width': 'NORMAL',
    });
    await tester.tap(find.text('Gece'));
    await settle(tester);
    expect(shown.map((look) => look.background), ['SEPIA', 'NIGHT', 'SEPIA']);
    await tester.pump(const Duration(seconds: 6));
  });
}
