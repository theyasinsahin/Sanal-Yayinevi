import 'package:betik/features/book/print_interest.dart';
import 'package:betik/features/writing/publisher_offers_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

Map<String, dynamic> _offer(String status, {bool open = true}) => {
  'data': {
    'openPublisherOffer': {
      'id': 'o1',
      'status': status,
      'open': open,
      'dealType': 'TRADITIONAL',
      'validUntil': '2027-01-20T10:00:00Z',
      'publisher': {'name': 'Çınar Yayınları'},
      'terms': {'royaltyPercent': 12.5, 'advance': true, 'printRun': 1500, 'rightsYears': 3, 'ebookRights': false, 'notes': ''},
      'deal': null,
    },
  },
};
Map<String, dynamic> _talk(List<Map<String, dynamic>> items) => {
  'data': {
    'offerMessages': {'items': items},
  },
};
Widget _sized(Widget child) => SizedBox(height: 880, child: child);

void main() {
  setUpAll(() => initializeDateFormatting('tr'));

  testWidgets('interest is shown as no obligation and can be taken back', (tester) async {
    Map<String, dynamic> interest(int count, bool mine) => {
      'id': 'b1',
      'printInterest': {'count': count, 'mine': mine},
    };
    final backend = FakeBackend({
      'BookPrintInterest': (_) => {
        'data': {'getBookById': interest(11, false)},
      },
      'SetPrintInterest': (_) => {
        'data': {'setPrintInterest': interest(12, true)},
      },
    });
    await openWidget(tester, backend, const PrintInterestCard(bookId: 'b1', isAuthor: false));
    expect(find.textContaining('11 okur basılı kitabı görmek istiyor. Bu ücretsiz ilgi bildirimi'), findsOneWidget);
    await tester.tap(find.text('BASILMASINI İSTİYORUM'));
    await tester.pumpAndSettle();
    expect(backend.of('SetPrintInterest').single.variables, {'bookId': 'b1', 'interested': true});
    expect(find.textContaining('12 okur'), findsOneWidget);
    expect(find.text('BASIM İLGİMİ GERİ ÇEK'), findsOneWidget);
  });

  testWidgets('a book that cannot have it shows nothing', (tester) async {
    final backend = FakeBackend({
      'BookPrintInterest': (_) => {
        'data': {
          'getBookById': {'id': 'b1', 'printInterest': null},
        },
      },
    });
    await openWidget(tester, backend, const PrintInterestCard(bookId: 'b1', isAuthor: false));
    expect(find.textContaining('basılmasını'), findsNothing);
  });

  testWidgets('offers and requests of a book are listed', (tester) async {
    final backend = FakeBackend({
      'AuthorOffersAndRequests': (_) => {
        'data': {
          'myPublisherOffers': {
            'items': [
              {
                'id': 'o1',
                'status': 'SENT',
                'dealType': 'TRADITIONAL',
                'createdAt': '2026-12-20T10:00:00Z',
                'publisher': {'name': 'Çınar Yayınları'},
              },
            ],
          },
          'myOfferRequests': {
            'items': [
              {
                'id': 'r1',
                'status': 'REPLIED',
                'createdAt': '2026-12-20T10:00:00Z',
                'publisher': {'name': 'Ada'},
              },
            ],
          },
        },
      },
    });
    await openWidget(tester, backend, _sized(const PublisherOffersScreen(bookId: 'b1')));
    expect(find.textContaining('Teklif almak ve yanıtlamak ücretsizdir'), findsOneWidget);
    expect(find.textContaining('Yeni · Yayınevi masrafı üstlenir'), findsOneWidget);
    expect(find.textContaining('Yanıtlandı'), findsOneWidget);
  });

  testWidgets('accepting asks first and says that nothing is signed', (tester) async {
    var status = 'VIEWED';
    final backend = FakeBackend({
      'OpenPublisherOffer': (_) => _offer(status),
      'OfferMessages': (_) => _talk([]),
      'RespondToOffer': (_) {
        status = 'ACCEPTED_FOR_TALKS';
        return {
          'data': {
            'respondToOffer': {'id': 'o1', 'status': status},
          },
        };
      },
    });
    await openWidget(tester, backend, _sized(const OfferDetailScreen(id: 'o1', isOffer: true)));
    expect(find.text('Telif oranı: %12,5'), findsOneWidget);
    expect(find.text('Mesajın'), findsNothing);
    await tester.ensureVisible(find.text('GÖRÜŞMEYİ KABUL ET'));
    await tester.tap(find.text('GÖRÜŞMEYİ KABUL ET'));
    await tester.pump(); // The button spins behind the dialog, so nothing settles.
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.textContaining('sözleşme imzalamak değildir'), findsOneWidget);
    expect(backend.of('RespondToOffer'), isEmpty);
    await tester.tap(find.text('KABUL ET'));
    await tester.pumpAndSettle();
    expect(backend.of('RespondToOffer').single.variables, {'id': 'o1', 'accept': true});
    expect(find.text('GÖRÜŞMEYİ KABUL ET'), findsNothing);
    expect(find.byType(TextField), findsOneWidget);
  });

  testWidgets('declining is sent, and a finished offer has no buttons', (tester) async {
    var status = 'VIEWED';
    final backend = FakeBackend({
      'OpenPublisherOffer': (_) => _offer(status, open: status == 'VIEWED'),
      'OfferMessages': (_) => _talk([]),
      'RespondToOffer': (_) {
        status = 'DECLINED';
        return {
          'data': {
            'respondToOffer': {'id': 'o1', 'status': status},
          },
        };
      },
    });
    await openWidget(tester, backend, _sized(const OfferDetailScreen(id: 'o1', isOffer: true)));
    await tester.ensureVisible(find.text('REDDET'));
    await tester.tap(find.text('REDDET'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.text('REDDET').last);
    await tester.pumpAndSettle();
    expect(backend.of('RespondToOffer').single.variables, {'id': 'o1', 'accept': false});
    expect(find.text('Reddedildi'), findsOneWidget);
    expect(find.text('REDDET'), findsNothing);
  });
}
