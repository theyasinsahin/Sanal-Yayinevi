import 'package:betik/features/writing/reader_insights_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

void main() {
  setUpAll(() => initializeDateFormatting('tr'));

  testWidgets('shows totals per chapter and hides chapters with too few readers', (tester) async {
    final backend = FakeBackend({
      'BookReaderInsights': (_) => {
        'data': {
          'bookReaderInsights': {
            'minReaders': 5,
            'readers': 20,
            'generatedAt': '2026-12-26T20:00:00.000Z',
            'summary': null,
            'chapters': [
              {
                'chapterId': 'a',
                'order': 1,
                'title': 'Fırtına',
                'enoughData': true,
                'readers': 20,
                'lossRate': null,
                'medianSeconds': 600,
                'skimmed': false,
                'activity': {'commentCount': 3, 'quoteCount': 2},
                'summary': {
                  'themes': ['Deniz'],
                  'praise': <String>[],
                  'criticism': ['Yavaş'],
                  'commentCount': 6,
                },
              },
              {
                'chapterId': 'b',
                'order': 2,
                'title': 'Liman',
                'enoughData': true,
                'readers': 15,
                'lossRate': 0.25,
                'medianSeconds': 40,
                'skimmed': true,
                'activity': {'commentCount': 0, 'quoteCount': 0},
                'summary': null,
              },
              {'chapterId': 'c', 'order': 3, 'title': 'Sis', 'enoughData': false},
            ],
          },
        },
      },
    });
    await openWidget(tester, backend, const SizedBox(height: 880, child: ReaderInsightsScreen(bookId: 'b1')));
    expect(find.text('Kitabını okuma süresi ölçülen 20 okur açtı.'), findsOneWidget);
    expect(find.text('20 okur · ortanca 10 dk · 3 yorum · 2 alıntı'), findsOneWidget);
    expect(find.text('Eleştiriler: Yavaş'), findsOneWidget);
    expect(find.text('15 okur · kayıp %25 · ortanca 40 sn · 0 yorum · 0 alıntı'), findsOneWidget);
    expect(find.text('Hızlı geçilmiş görünüyor'), findsOneWidget);
    expect(find.text('Yeterli veri yok (5 okurdan az)'), findsOneWidget);
    expect(backend.of('BookReaderInsights').single.variables, {'bookId': 'b1'});
  });
}
