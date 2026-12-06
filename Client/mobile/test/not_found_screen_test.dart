import 'package:betik/features/community/community_screens.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

Future<GoRouter> _pump(WidgetTester tester) async {
  final router = GoRouter(
    initialLocation: '/yok',
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => const Scaffold(body: Text('ana sayfa')),
      ),
      GoRoute(
        path: '/feed',
        builder: (_, _) => const Scaffold(body: Text('keşfet')),
      ),
      GoRoute(path: '/yok', builder: (_, _) => const NotFoundScreen()),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(MaterialApp.router(routerConfig: router));
  await tester.pumpAndSettle();
  return router;
}

void main() {
  testWidgets('404 yırtık sayfa cümlesini ve yeni metni gösterir', (tester) async {
    await _pump(tester);

    expect(find.text('Kitaptan yırtılmış bir sayfaya denk geldin.'), findsOneWidget);
    expect(find.textContaining('hiç yazılmamış, kopmuş ya da başka bir yere taşınmış'), findsOneWidget);
    expect(find.text('EKSİK SAYFA · 404'), findsOneWidget);
    expect(find.text('Bu Sayfa Kitapta Yok'), findsNothing);
  });

  testWidgets('yırtık sayfa çizimi ekran okuyuculardan gizlidir', (tester) async {
    final handle = tester.ensureSemantics();
    await _pump(tester);

    expect(find.byKey(const ValueKey('not-found-illustration')), findsOneWidget);
    expect(find.bySemanticsLabel('BETİK · EKSİK SAYFA'), findsNothing);
    handle.dispose();
  });

  testWidgets('küçük ekranda taşma olmaz', (tester) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await _pump(tester);

    expect(tester.takeException(), isNull);
  });

  testWidgets('düğmeler ana sayfaya ve keşfete götürür', (tester) async {
    final router = await _pump(tester);

    await tester.ensureVisible(find.text('KİTAPLARI KEŞFET'));
    await tester.tap(find.text('KİTAPLARI KEŞFET'));
    await tester.pumpAndSettle();
    expect(find.text('keşfet'), findsOneWidget);

    router.go('/yok');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('ANA SAYFAYA DÖN'));
    await tester.tap(find.text('ANA SAYFAYA DÖN'));
    await tester.pumpAndSettle();
    expect(find.text('ana sayfa'), findsOneWidget);
  });
}
