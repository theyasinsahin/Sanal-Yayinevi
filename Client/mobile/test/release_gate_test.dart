import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

import 'package:betik/app.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/release/release_gate.dart';

ReleaseGate _gate(String installed, http.Client client) => ReleaseGate(
  api: GraphQLClient(endpoint: 'http://test', readToken: () => null, httpClient: client),
  installedVersion: installed,
);

http.Client _answer(Map<String, Object?> config) => MockClient(
  (_) async => http.Response(
    jsonEncode({
      'data': {'mobileAppConfig': config},
    }),
    200,
    headers: {'content-type': 'application/json'},
  ),
);

Map<String, Object?> _config({String minimum = '1.0.0', String latest = '1.0.0', bool funding = true}) => {
  'minimumVersion': minimum,
  'latestVersion': latest,
  'fundingEnabled': funding,
  'androidStoreUrl': 'https://play.google.com/store/apps/details?id=tr.betik.app',
  'iosStoreUrl': '',
};

void main() {
  group('compareVersions', () {
    test('compares numerically and ignores build suffixes', () {
      expect(compareVersions('1.10.0', '1.9.0'), greaterThan(0));
      expect(compareVersions('1.0.0', '1.0.0+7'), 0);
      expect(compareVersions('0.9.9', '1.0.0'), lessThan(0));
    });

    test('unknown values compare as null', () {
      expect(compareVersions('', '1.0.0'), isNull);
      expect(compareVersions('1.0.0', 'latest'), isNull);
    });
  });

  group('ReleaseGate', () {
    test('blocks only versions older than the minimum', () async {
      final older = _gate('1.0.0', _answer(_config(minimum: '1.2.0', latest: '1.3.0')));
      await older.refresh();
      expect(older.updateRequired, isTrue);
      expect(older.updateAvailable, isFalse);

      final current = _gate('1.2.0', _answer(_config(minimum: '1.2.0', latest: '1.3.0')));
      await current.refresh();
      expect(current.updateRequired, isFalse);
      expect(current.updateAvailable, isTrue);
    });

    test('fails open when the server cannot be reached or does not know the query', () async {
      final offline = _gate('1.0.0', MockClient((_) async => throw http.ClientException('offline')));
      await offline.refresh();
      expect(offline.updateRequired, isFalse);
      expect(offline.fundingEnabled, isTrue);

      final oldServer = _gate(
        '1.0.0',
        MockClient(
          (_) async => http.Response(
            jsonEncode({
              'errors': [
                {'message': 'Cannot query field "mobileAppConfig" on type "Query".'},
              ],
            }),
            400,
            headers: {'content-type': 'application/json'},
          ),
        ),
      );
      await oldServer.refresh();
      expect(oldServer.updateRequired, isFalse);
    });

    test('an unknown installed version is never blocked', () async {
      final gate = _gate('', _answer(_config(minimum: '9.0.0')));
      await gate.refresh();
      expect(gate.updateRequired, isFalse);
    });

    test('exposes the funding switch from the server', () async {
      final gate = _gate('1.0.0', _answer(_config(funding: false)));
      expect(gate.fundingEnabled, isTrue); // until the server has answered
      await gate.refresh();
      expect(gate.fundingEnabled, isFalse);
    });
  });

  group('UpdateRequiredScreen', () {
    Future<void> pump(WidgetTester tester, MobileAppConfig config, TargetPlatform platform) => tester.pumpWidget(
      MaterialApp(
        home: UpdateRequiredScreen(config: config, installedVersion: '1.0.0', platform: platform),
      ),
    );
    final config = MobileAppConfig.fromJson(_config(minimum: '1.2.0'));

    testWidgets('names the versions and offers the store link when there is one', (tester) async {
      await pump(tester, config, TargetPlatform.android);
      expect(find.text('Güncelleme gerekli'), findsOneWidget);
      expect(find.textContaining('1.2.0'), findsOneWidget);
      expect(tester.widget<OutlinedButton>(find.byType(OutlinedButton)).onPressed, isNotNull);
    });

    testWidgets('has no dead button while the store listing is unknown', (tester) async {
      await pump(tester, config, TargetPlatform.iOS);
      expect(find.byType(OutlinedButton), findsNothing);
    });
  });
}
