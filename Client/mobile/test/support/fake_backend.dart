import 'dart:convert';

import 'package:betik/core/app_services.dart';
import 'package:betik/core/auth/auth_controller.dart';
import 'package:betik/core/auth/session.dart';
import 'package:betik/core/config/app_config.dart';
import 'package:betik/core/network/graphql_client.dart';
import 'package:betik/core/network/subscription_client.dart';
import 'package:betik/core/offline_library.dart';
import 'package:betik/core/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

const testConfig = AppConfig(
  apiUrl: 'http://test',
  wsUrl: '',
  webUrl: 'http://web.test',
  cloudinaryCloudName: '',
  cloudinaryUploadPreset: '',
  googleServerClientId: '',
  googleIosClientId: '',
);

String testToken() {
  String part(Object value) => base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
  final expires = DateTime.now().add(const Duration(days: 1)).millisecondsSinceEpoch ~/ 1000;
  return '${part({'alg': 'none'})}.${part({'exp': expires})}.x';
}

typedef FakeAnswer = Map<String, dynamic> Function(Map<String, dynamic> variables);

const testMe = {
  'data': {
    'me': {'id': 'me', 'username': 'okur', 'fullName': 'Okur', 'email': '', 'role': 'USER'},
  },
};

typedef FakeCall = ({String query, Map<String, dynamic> variables});

/// Answers by operation name; every request is kept in [calls].
class FakeBackend {
  FakeBackend(Map<String, FakeAnswer> answers) : answers = {'Me': (_) => testMe, ...answers};
  final Map<String, FakeAnswer> answers;
  final calls = <FakeCall>[];
  final authenticated = <String>[];

  Iterable<FakeCall> of(String operation) => calls.where((call) => call.query.contains(' $operation('));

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

Map<String, dynamic> fakeError(String code, String message) => {
  'data': null,
  'errors': [
    {
      'message': message,
      'extensions': {'code': code},
    },
  ],
};

Future<void> openWidget(
  WidgetTester tester,
  FakeBackend backend,
  Widget child, {
  bool signedIn = true,
  Future<OfflineLibrary> Function()? offline,
}) async {
  tester.view.physicalSize = const Size(400, 900);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final session = signedIn
      ? Session(testToken(), const SessionUser(id: 'me', username: 'okur', fullName: 'Okur', email: '', role: 'USER'))
      : null;
  final services = (await tester.runAsync(() async {
    return AppServices.create(
      config: testConfig,
      sessionStore: MemorySessionStore(session),
      localStore: MemoryLocalStore(),
      api: GraphQLClient(endpoint: 'http://test', readToken: () => session?.token, httpClient: backend.client),
      subscriptions: SubscriptionClient(url: '', readToken: () => null),
      appVersion: '',
      // Made here, outside the test's fake clock, because it works with real files.
      offline: await offline?.call(),
    );
  }))!;
  expect(services.auth.isSignedIn, signedIn);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        Provider<AppServices>.value(value: services),
        ChangeNotifierProvider<AuthController>.value(value: services.auth),
        ChangeNotifierProvider<OfflineLibrary>.value(value: services.offline),
        ChangeNotifierProvider<ReadingPreferences>.value(value: services.readingPreferences),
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
  await settle(tester);
}

Future<void> settle(WidgetTester tester) async {
  await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 40)));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
}
