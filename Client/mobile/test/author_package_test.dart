import 'package:betik/features/writing/chapter_autosave.dart';
import 'package:betik/features/writing/chapter_schedule.dart';
import 'package:betik/features/writing/dashboard_screen.dart';
import 'package:betik/features/writing/manuscript_review_screen.dart';
import 'package:betik/features/writing/reader_insights_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

const _locked = 'Bu özellik hesabında açık değil.';

FakeAnswer _me(List<String> rights) =>
    (_) => {
      'data': {
        'me': {...(testMe['data'] as Map)['me'] as Map, 'entitlements': rights},
      },
    };

void main() {
  setUpAll(() => initializeDateFormatting('tr'));
  final time = DateTime(DateTime.now().year + 1, 1, 3, 20);

  Future<void> bar(WidgetTester tester, FakeBackend backend, ChapterDraft chapter, {DateTime? picked}) => openWidget(
    tester,
    backend,
    ChapterScheduleBar(chapter: chapter, busy: false, run: (action) => action(), pickTime: (_, {current}) async => picked),
  );
  ChapterDraft hidden({String? state}) => ChapterDraft(
    id: 'c1',
    title: 'Fırtına',
    content: '<p>x</p>',
    isHidden: true,
    publishAt: state == null ? null : time,
    scheduleState: state,
  );

  testWidgets('a hidden chapter gets the chosen time in UTC, never one in the past', (tester) async {
    final backend = FakeBackend({});
    await bar(tester, backend, hidden(), picked: DateTime(2020));
    await tester.tap(find.text('Yayın zamanı seç'));
    await tester.pump();
    expect(find.text('İleri bir tarih ve saat seç.'), findsOneWidget);
    expect(backend.of('ScheduleChapter'), isEmpty);
    await tester.pump(const Duration(seconds: 6));

    await bar(tester, backend, hidden(), picked: time);
    await tester.tap(find.text('Yayın zamanı seç'));
    await tester.pumpAndSettle();
    expect(backend.of('ScheduleChapter').single.variables, {'chapterId': 'c1', 'publishAt': time.toUtc().toIso8601String()});
  });

  testWidgets('a plan is shown and can be dropped, also without the right', (tester) async {
    final backend = FakeBackend({'Me': _me([])});
    await bar(tester, backend, hidden(state: 'SCHEDULED'));
    expect(find.textContaining('kendiliğinden yayınlanacak'), findsOneWidget);
    expect(find.text('Zamanı değiştir'), findsNothing);
    await tester.tap(find.text('Planı kaldır'));
    await tester.pumpAndSettle();
    expect(backend.of('CancelChapterSchedule').single.variables, {'chapterId': 'c1'});
  });

  testWidgets('without the right the lock takes the place of planning', (tester) async {
    await bar(tester, FakeBackend({'Me': _me([])}), hidden());
    expect(find.text(_locked), findsOneWidget);
    expect(find.text('Yayın zamanı seç'), findsNothing);
  });

  testWidgets('the analysis and a new review say that they are closed', (tester) async {
    final refusal = fakeError('ENTITLEMENT_REQUIRED', 'Yazar paketinde');
    await openWidget(
      tester,
      FakeBackend({'BookReaderInsights': (_) => refusal}),
      const SizedBox(height: 880, child: ReaderInsightsScreen(bookId: 'b1')),
    );
    expect(find.text(_locked), findsOneWidget);
    expect(find.textContaining('Yazar paketi'), findsNothing);
    await openWidget(
      tester,
      FakeBackend({
        'Me': _me([]),
        'ManuscriptReview': (_) => {
          'data': {'manuscriptReview': null},
        },
      }),
      const SizedBox(height: 880, child: ManuscriptReviewScreen(bookId: 'b1')),
    );
    expect(find.text(_locked), findsOneWidget);
  });

  testWidgets('the writing desk plans hidden chapters and opens the beta room as a private room', (tester) async {
    Map<String, dynamic> chapter(String id, String title, {bool isHidden = false, String? state}) => {
      'id': id,
      'title': title,
      'content': '<p>Metin</p>',
      'isHidden': isHidden,
      'canReadContent': true,
      'accessStatus': 'READABLE',
      'pageCount': 1,
      'wordCount': 1,
      'publishAt': state == null ? null : time.toUtc().toIso8601String(),
      'scheduleState': state,
    };
    final backend = FakeBackend({
      'GetBookById': (_) => {
        'data': {
          'getBookById': {
            'id': 'b1',
            'title': 'Liman',
            'kind': 'DIGITAL',
            'status': 'WRITING',
            'digitalStatus': 'PUBLISHED',
            'authorId': 'me',
            'chapters': [chapter('c1', 'Sis', isHidden: true, state: 'SCHEDULED'), chapter('c2', 'Fener')],
          },
        },
      },
    });
    await openWidget(tester, backend, const SizedBox(height: 880, child: DashboardScreen(bookId: 'b1')));
    expect(find.text('Sis · Planlı'), findsOneWidget);
    expect(find.text('Planı kaldır'), findsOneWidget);
    await tester.tap(find.byTooltip('Bölümler'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('BETA OKUR ODASI AÇ'));
    await tester.pumpAndSettle();
    expect(find.text('Beta Okur Odası Aç'), findsOneWidget);
    expect(find.text('Herkese Açık'), findsNothing);
    expect(find.textContaining('En az 4 karakter'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
