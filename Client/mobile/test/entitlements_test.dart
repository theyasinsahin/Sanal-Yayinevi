import 'dart:convert';
import 'dart:io';

import 'package:betik/core/auth/auth_controller.dart';
import 'package:betik/core/auth/session.dart';
import 'package:betik/core/network/api_error.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/theme/app_theme.dart';
import 'package:betik/core/widgets/locked_feature.dart';
import 'package:betik/features/auth/birth_date_field.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _user = {'id': 'u1', 'username': 'okur', 'fullName': 'Okur', 'email': 'o@x.y', 'role': 'USER'};

String _jwt() {
  final exp = DateTime.now().add(const Duration(days: 1)).millisecondsSinceEpoch ~/ 1000;
  return 'a.${base64Url.encode(utf8.encode(jsonEncode({'exp': exp})))}.c';
}

void main() {
  test('rights come from me, are stored and replaced when they change', () async {
    var rights = ['READER_QUOTE_NOTEBOOK'];
    final store = MemorySessionStore(Session(_jwt(), SessionUser.fromJson(_user)));
    final auth = AuthController(store: store, revalidateEvery: Duration.zero);
    auth.attach(
      GraphQLClient(
        endpoint: 'http://test',
        readToken: () => auth.token,
        httpClient: MockClient(
          (_) async => http.Response(
            jsonEncode({
              'data': {
                'me': {..._user, 'entitlements': rights},
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          ),
        ),
      ),
    );
    await auth.initialise();
    expect(auth.user!.can('READER_QUOTE_NOTEBOOK'), isTrue, reason: 'unknown: the server decides');
    await pumpEventQueue();
    expect(auth.user!.entitlements, ['READER_QUOTE_NOTEBOOK']);
    expect(auth.user!.can('READER_OFFLINE'), isFalse);
    expect(SessionUser.fromJson((await store.read())!.user.toJson()).can('READER_QUOTE_NOTEBOOK'), isTrue);

    rights = [];
    await auth.validate();
    expect(auth.user!.can('READER_QUOTE_NOTEBOOK'), isFalse);
    auth.dispose();
  });

  test('a refused right shows only the lock text, never the server details', () {
    final error = ApiException.fromGraphQL([
      {
        'message': 'Okur paketinde var: 59,99 TL',
        'extensions': {
          'code': 'ENTITLEMENT_REQUIRED',
          'entitlement': 'READER_QUOTE_NOTEBOOK',
          'plans': ['READER'],
        },
      },
    ]);
    expect(error.isLocked, isTrue);
    expect(error.message, 'Bu özellik hesabında açık değil.');
  });

  testWidgets('the lock has no price, button or link', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildBetikTheme(),
        home: const Scaffold(body: LockedFeature(title: 'Not defteri')),
      ),
    );
    expect(find.text('Bu özellik hesabında açık değil.'), findsOneWidget);
    expect(find.byWidgetPredicate((w) => w is ButtonStyleButton || (w is InkWell && w.onTap != null)), findsNothing);
  });

  test('no source of the app offers packages, prices or the way to buy them', () {
    // Printed books link to their own shop: a physical product, not a package.
    const printed = ['lib/features/printed/', 'lib/features/admin/', 'lib/core/utils/format.dart'];
    final forbidden = RegExp(
      r'paketler|abonelik/|satın al|satin-al|yearlyMinor|monthlyMinor|startSubscription|₺|[0-9] TL',
      caseSensitive: false,
    );
    final hits = [
      for (final file in Directory(
        'lib',
      ).listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.dart') && !printed.any(f.path.startsWith)))
        for (final line in file.readAsLinesSync())
          if (forbidden.hasMatch(line) && !line.trimLeft().startsWith('//')) '${file.path}: ${line.trim()}',
    ];
    expect(hits, isEmpty);
  });

  group('birth date', () {
    final now = DateTime.utc(2026, 12, 27, 22); // 28 December in Türkiye
    test('reads real days only', () {
      expect(isoBirthDate('07.03.1995'), '1995-03-07');
      expect(isoBirthDate('29.02.2000'), '2000-02-29');
      for (final wrong in ['', '7.3.1995', '31.02.1995', '01.13.1995', '01.01.1899']) {
        expect(isoBirthDate(wrong), isNull, reason: wrong);
      }
    });
    test('13 years in Türkiye', () {
      expect(birthDateProblem('28.12.2013', now: now), isNull);
      expect(birthDateProblem('29.12.2013', now: now), contains('en az 13'));
      expect(birthDateProblem('01.01.2030', now: now), 'Geçerli bir doğum tarihi gir.');
      expect(birthDateProblem('', now: now), 'Doğum tarihini gir.');
    });
  });
}
