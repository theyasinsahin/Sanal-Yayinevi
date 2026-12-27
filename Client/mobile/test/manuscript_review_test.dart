import 'package:betik/features/writing/manuscript_review_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

void main() {
  setUpAll(() => initializeDateFormatting('tr'));

  Future<void> open(WidgetTester tester, Map<String, dynamic>? review) => openWidget(
    tester,
    FakeBackend({
      'ManuscriptReview': (_) => {
        'data': {'manuscriptReview': review},
      },
    }),
    const SizedBox(height: 880, child: ManuscriptReviewScreen(bookId: 'b1')),
  );

  testWidgets('shows the report as a pre-assessment', (tester) async {
    await open(tester, {
      'state': 'DONE',
      'failure': null,
      'outdated': true,
      'sharedWithPublishers': false,
      'finishedAt': null,
      'metrics': {'words': 52000, 'chapters': 12, 'estimatedPages': 208},
      'report': {
        'summary': 'Bir fener bekçisi.',
        'strengths': ['Canlı dil'],
        'risks': <String>[],
        'rubric': [
          {'key': 'PLOT', 'score': 4},
        ],
        'consistencyIssues': [
          {
            'chapterRefs': [2, 5],
            'note': 'Mevsim değişiyor',
          },
        ],
        'genreSuggestions': [
          {'name': 'Roman'},
        ],
        'audienceSuggestion': null,
      },
    });
    expect(find.textContaining('yayın kararı değildir'), findsOneWidget);
    expect(find.text('Bu rapor metnin önceki hâline ait.'), findsOneWidget);
    expect(find.text('52000 sözcük · 12 bölüm · yaklaşık 208 sayfa · yayınevleri göremiyor'), findsOneWidget);
    expect(find.text('Kurgu: 4/5'), findsOneWidget);
    expect(find.text('Bölüm 2, 5: Mevsim değişiyor'), findsOneWidget);
    expect(find.text('Geliştirilecek yönler'), findsNothing);
  });

  testWidgets('explains where to ask for a first review', (tester) async {
    await open(tester, null);
    expect(find.textContaining('Henüz ön değerlendirme yok'), findsOneWidget);
  });

  testWidgets('explains a review that is still in the queue', (tester) async {
    await open(tester, {'state': 'PENDING', 'report': null});
    expect(find.textContaining('Değerlendirme sırada'), findsOneWidget);
  });
}
