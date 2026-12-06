import 'dart:convert';

import 'package:betik/core/app_services.dart';
import 'package:betik/core/auth/auth_controller.dart';
import 'package:betik/core/auth/session.dart';
import 'package:betik/core/config/app_config.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/network/subscription_client.dart';
import 'package:betik/core/theme/app_theme.dart';
import 'package:betik/core/widgets/ui.dart';
import 'package:betik/features/funding/checkout_screen.dart';
import 'package:betik/features/funding/funding_shared.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

// The server can switch payments off for a store build (`fundingEnabled=false`).
// These tests pin that the mobile checkout honours the switch even though the
// payment mode and the campaign are open.

const _config = AppConfig(
  apiUrl: 'http://test',
  wsUrl: '',
  webUrl: 'http://web.test',
  cloudinaryCloudName: '',
  cloudinaryUploadPreset: '',
  googleServerClientId: '',
  googleIosClientId: '',
);

final _campaign = {
  'id': 'campaign-1',
  'bookId': 'book-1',
  'title': 'Deneme Kampanyası',
  'environment': 'SANDBOX',
  'state': 'ACTIVE',
  'targetMinor': 100000,
  'acceptedMinor': 0,
  'reservedMinor': 0,
  'availableMinor': 100000,
  'unitPriceMinor': 10000,
  'printRun': 10,
  'soldQuantity': 0,
  'reservedQuantity': 0,
  'supporterCount': 0,
  'progressPercent': 0,
  'startsAt': '2026-12-01T10:00:00.000Z',
  'endsAt': '2026-12-31T10:00:00.000Z',
  'policy': {
    'maxOrderQuantity': 10,
    'donationMinMinor': 5000,
    'donationMaxMinor': 10000000,
    'quickAmountsMinor': [5000, 10000],
  },
  'updates': <Object>[],
};

class _Backend {
  _Backend({required this.fundingEnabled});
  final bool fundingEnabled;
  final operations = <String>[];

  Future<http.Response> handle(http.Request request) async {
    final query = (jsonDecode(request.body) as Map)['query'] as String;
    final Object data;
    if (query.contains('MobileAppConfig')) {
      operations.add('MobileAppConfig');
      data = {
        'mobileAppConfig': {
          'minimumVersion': '1.0.0',
          'latestVersion': '1.0.0',
          'fundingEnabled': fundingEnabled,
          'androidStoreUrl': '',
          'iosStoreUrl': '',
        },
      };
    } else if (query.contains('PrintOverview')) {
      operations.add('PrintOverview');
      data = {
        'printPaymentMode': 'SANDBOX',
        'printOverview': {
          'bookId': 'book-1',
          'digitalStatus': 'PUBLISHED',
          'writingStatus': 'COMPLETED',
          'interestCount': 0,
          'interested': false,
          'campaign': _campaign,
        },
      };
    } else {
      operations.add(RegExp(r'(?:query|mutation)\s+(\w+)').firstMatch(query)?.group(1) ?? query);
      data = {};
    }
    return http.Response.bytes(utf8.encode(jsonEncode({'data': data})), 200, headers: {'content-type': 'application/json'});
  }
}

Future<AppServices> _services(_Backend backend) async {
  final auth = AuthController(store: MemorySessionStore(), revalidateEvery: Duration.zero);
  final services = await AppServices.create(
    config: _config,
    sessionStore: MemorySessionStore(),
    localStore: MemoryLocalStore(),
    api: GraphQLClient(endpoint: 'http://test', readToken: () => auth.token, httpClient: MockClient((request) => backend.handle(request))),
    subscriptions: SubscriptionClient(url: '', readToken: () => null),
    appVersion: '',
  );
  await services.release.refresh();
  return services;
}

Widget _app(AppServices services, Widget screen) => MultiProvider(
  providers: [
    Provider<AppServices>.value(value: services),
    ChangeNotifierProvider<AuthController>.value(value: services.auth),
  ],
  child: MaterialApp.router(
    theme: buildBetikTheme(),
    routerConfig: GoRouter(
      routes: [GoRoute(path: '/', builder: (_, _) => screen)],
    ),
  ),
);

Future<void> _openCheckout(WidgetTester tester, _Backend backend) async {
  tester.view.physicalSize = const Size(800, 4000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final services = await tester.runAsync(() => _services(backend));
  await tester.pumpWidget(_app(services!, const CheckoutScreen(bookId: 'book-1')));
  await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
  await tester.pump();
  await tester.pump();
  // Accept the basket terms: with the switch on this is all that is missing.
  await tester.tap(find.byType(CheckboxListTile).first);
  await tester.pump();
}

Finder _button(String label) => find.byWidgetPredicate((widget) => widget is BusyButton && widget.label == label);

BusyButton _submit(WidgetTester tester) => tester.widget<BusyButton>(find.byType(BusyButton).first);

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  testWidgets('control: with funding enabled the basket can be submitted', (tester) async {
    final backend = _Backend(fundingEnabled: true);
    await _openCheckout(tester, backend);
    expect(find.textContaining('henüz açılmadı'), findsNothing);
    expect(_submit(tester).label, 'Test ödeme rezervasyonu oluştur');
    expect(_submit(tester).onPressed, isNotNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('with funding switched off the checkout cannot be submitted and says so', (tester) async {
    final backend = _Backend(fundingEnabled: false);
    await _openCheckout(tester, backend);
    expect(find.textContaining('henüz açılmadı'), findsOneWidget);
    expect(_submit(tester).onPressed, isNull, reason: 'campaign ACTIVE and mode SANDBOX: only the funding switch keeps the basket closed');
    await tester.tap(find.byType(BusyButton).first, warnIfMissed: false);
    await tester.pump();
    expect(backend.operations, isNot(contains('StartPrintCheckout')));
    await tester.pumpWidget(const SizedBox.shrink());
  });

  group('PaymentCard', () {
    final pending = {
      'id': 'payment-1',
      'bookId': 'book-1',
      'state': 'PENDING',
      'provider': 'SANDBOX',
      'amountMinor': 10000,
      'donationMinor': 10000,
      'orderMinor': 0,
      'quantity': 0,
      'createdAt': '2026-12-01T10:00:00.000Z',
      'issue': '',
    };

    Future<void> pump(WidgetTester tester, {required bool allowPayment}) async {
      final services = await tester.runAsync(() => _services(_Backend(fundingEnabled: true)));
      await tester.pumpWidget(
        _app(
          services!,
          Scaffold(
            body: SingleChildScrollView(
              child: PaymentCard(payment: pending, mode: 'SANDBOX', allowPayment: allowPayment, onChanged: () async {}),
            ),
          ),
        ),
      );
    }

    testWidgets('a waiting payment can be continued while funding is open', (tester) async {
      await pump(tester, allowPayment: true);
      expect(_button('Test ödemesini başarılı sonuçlandır'), findsOneWidget);
    });

    testWidgets('a waiting payment cannot be continued while funding is closed, only cancelled', (tester) async {
      await pump(tester, allowPayment: false);
      expect(_button('Test ödemesini başarılı sonuçlandır'), findsNothing);
      expect(_button('Başarısız ödeme dene'), findsNothing);
      expect(find.text('Ödemeyi iptal et'), findsOneWidget);
    });
  });
}
