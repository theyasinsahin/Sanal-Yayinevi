// Verification batch 7 — printed catalogue (submit, admin review, rating,
// shelf, page quote, author claim).
import 'package:betik/core/widgets/panels.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';

import 'support/content.dart';
import 'support/harness.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('printed books', (tester) async {
    final h = Harness(tester, binding, 'commerce');
    await h.start();
    final stamp = DateTime.now().millisecondsSinceEpoch.toString().substring(7);
    late TestUser supporter;
    late TestUser claimant;
    String? printedId;

    Future<Map> row(String collection, String id) async => (await h.dbFind(collection, {'_id': Harness.oid(id)})).first as Map;
    Finder inPanel(String marker, Finder f) => find.descendant(
      of: find.ancestor(of: find.textContaining(marker), matching: find.byType(PanelCard)).first,
      matching: f,
    );

    await h.scenario('SETUP', 'Register supporter and claimant', () async {
      supporter = await registerUser(h, 'cs');
      claimant = await registerUser(h, 'cc');
    });

    // ------------------------------------------------------------ printed
    await h.login(supporter.email, password: supporter.password);

    await h.scenario('F-PRINTED-02/03', 'Submit a printed book: client rules, server accepts, listed as under review', () async {
      await h.go('/');
      await h.push('/printed-books');
      await h.tap(find.text('BASILI KİTAP EKLE'));
      await h.waitFor(find.text('Basılı kitap ekle'));
      await h.typeIn('ISBN', '123');
      await h.tap(find.text('ISBN İLE BUL'));
      await h.settle(6);
      await h.shot('printed_isbn_invalid');
      h.note('ISBN-INVALID-VISIBLE ${h.visibleTexts(12)}');
      await h.typeIn('ISBN', '');
      await h.reveal(find.text('İNCELEME İSTEĞİ GÖNDER'));
      await h.tap(find.text('İNCELEME İSTEĞİ GÖNDER'));
      await h.settle(4);
      expect(
        h.hasContaining('Kitap adı zorunludur') || h.hasContaining('Yayın kanıtı bağlantısı zorunludur'),
        isTrue,
        reason: h.visibleTexts(),
      );
      await h.typeIn('Kitap adı', 'Basılı Doğrulama Romanı $stamp');
      await h.typeIn('Yazar', 'Basılı Yazar');
      await h.typeIn('Yayınevi', 'Sandbox Yayınları');
      await h.typeIn('Basım yılı', '2021');
      await h.typeIn('Sayfa sayısı', '240');
      await h.typeIn('Açıklama', 'Mobil uygulamadan eklenen basılı kitap doğrulama kaydı, yirmi karakterden uzun.');
      await h.typeIn('Yayın kanıtı bağlantısı', 'http://kanit.invalid/kitap');
      await h.dismissKeyboard();
      final format = find.text('Seçin');
      if (format.evaluate().isNotEmpty) {
        await h.tap(format);
        await h.tap(find.text('Roman').last, scroll: false);
      }
      final chips = find.byType(FilterChip);
      await h.reveal(chips);
      await h.tap(chips.first);
      await h.tap(find.text('İNCELEME İSTEĞİ GÖNDER'));
      await h.waitFor(find.textContaining('https:// ile başlamalıdır'));
      await h.typeIn('Yayın kanıtı bağlantısı', 'https://kanit.invalid/kitap');
      await h.dismissKeyboard();
      await h.tap(find.text('İNCELEME İSTEĞİ GÖNDER'));
      await h.settle(10);
      h.note('PRINTED-SUBMIT ${h.visibleTexts(80)}');
      await h.shot('printed_submit_result');
      await h.reveal(find.textContaining('İsteğiniz Betik\'e iletildi'));
      final rows = await h.dbFind('books', {'title': 'Basılı Doğrulama Romanı $stamp'});
      expect(rows.length, 1);
      printedId = '${(rows.first as Map)['_id']}';
      expect((rows.first as Map)['publicationStatus'], 'PENDING');
      await h.go('/');
      await h.push('/printed-books');
      await h.waitFor(find.textContaining('Basılı Kitap Katkılarım'));
      await h.tap(find.textContaining('Basılı Kitap Katkılarım'));
      await h.waitFor(find.text('İncelemede'));
      await h.shot('printed_my_submissions');
    });

    await h.scenario('F-ADM-05a', 'Admin approves the printed book in the review queue', () async {
      await h.login(adminEmail);
      await h.go('/');
      await h.push('/admin/printed-books');
      await h.waitFor(find.textContaining('Basılı Doğrulama Romanı $stamp'));
      await h.shot('admin_printed_queue');
      await h.tap(inPanel('Basılı Doğrulama Romanı $stamp', find.text('ONAYLA')));
      await h.settle(4);
      if (find.byType(AlertDialog).evaluate().isNotEmpty) await h.dialogTap('Onayla');
      await h.waitUntil(() async => (await row('books', printedId!))['publicationStatus'] == 'APPROVED', what: 'printed approved');
    });

    await h.scenario('F-PRINTED-01/04/05', 'Catalogue lists the book; detail; rate and review; update; remove; add again', () async {
      await h.login(supporter.email, password: supporter.password);
      await h.go('/');
      await h.push('/printed-books');
      final search = find.descendant(
        of: find.widgetWithText(TextField, 'Kitap, yazar, yayınevi veya ISBN ara'),
        matching: find.byType(EditableText),
      );
      await h.type(search, 'Basılı Doğrulama Romanı $stamp');
      await h.dismissKeyboard();
      await h.waitFor(find.text('1 basılı eser'));
      await h.tap(find.text('Basılı Doğrulama Romanı $stamp').last);
      await h.waitFor(find.text('Okudum ve değerlendirdim'));
      expect(find.text('Sandbox Yayınları'), findsWidgets);
      await h.reveal(find.text('OKUDUM, KİTAPLIĞIMA EKLE'));
      await h.tap(find.text('OKUDUM, KİTAPLIĞIMA EKLE'));
      await h.waitFor(find.text('Lütfen 1–5 arasında bir puan seçin.'));
      await h.tap(find.byIcon(Icons.star_border).at(3));
      final review = find.descendant(
        of: find.widgetWithText(TextField, 'Değerlendirmeniz (isteğe bağlı)'),
        matching: find.byType(EditableText),
      );
      await h.type(review, 'Akıcı ve güçlü bir roman.');
      await h.dismissKeyboard();
      await h.tap(find.text('OKUDUM, KİTAPLIĞIMA EKLE'));
      await h.waitFor(find.text('Değerlendirmeniz kaydedildi.'));
      final reading =
          (await h.dbFind('printedbookreadings', {'bookId': Harness.oid(printedId!), 'userId': Harness.oid(supporter.id)})).first as Map;
      expect(reading['rating'], 4);
      await h.shot('printed_review');
      await h.tap(find.text('Okuduklarımdan kaldır'));
      await h.waitFor(find.text('Okuduklarınızdan kaldırıldı.'));
      expect(
        await h.dbCount('printedbookreadings', {
          'bookId': Harness.oid(printedId!),
          'userId': Harness.oid(supporter.id),
          'isDeleted': {r'$ne': true},
        }),
        0,
      );
      await h.tap(find.byIcon(Icons.star_border).at(4));
      await h.tap(find.text('OKUDUM, KİTAPLIĞIMA EKLE'));
      await h.waitFor(find.text('Değerlendirmeniz kaydedildi.'));
    });

    await h.scenario('F-QUOTE-09', 'Quote from the printed book with a page number (range checked)', () async {
      await h.reveal(find.text('ALINTIYI PAYLAŞ'));
      await h.typeIn('Kısa alıntı', 'Basılı kitaptan sayfa numaralı alıntı.');
      await h.typeIn('Sayfa numarası', '999');
      await h.dismissKeyboard();
      await h.tap(find.text('ALINTIYI PAYLAŞ'));
      await h.waitFor(find.text('Sayfa numarası 1 ile 240 arasında olmalıdır.'));
      await h.typeIn('Sayfa numarası', '42');
      await h.dismissKeyboard();
      await h.tap(find.text('ALINTIYI PAYLAŞ'));
      await h.waitFor(find.text('Alıntınız kaydedildi.'));
      final quote = (await h.dbFind('quotes', {'bookId': Harness.oid(printedId!), 'userId': Harness.oid(supporter.id)})).first as Map;
      expect(quote['pageNumber'], 42);
      await h.waitFor(find.textContaining('Sayfa 42'));
    });

    await h.scenario('F-PRINTED-06', 'Printed shelf on the profile lists the rated book', () async {
      await h.go('/profile?tab=printed');
      await h.waitFor(find.text('1 basılı kitap okundu'));
      expect(find.text('Basılı Doğrulama Romanı $stamp'), findsOneWidget);
      await h.shot('printed_shelf');
    });

    await h.scenario('F-PRINTED-07/F-ADM-05b', 'Author claim: validation, submit, admin approves, claimant gets chapter tools', () async {
      await h.login(claimant.email, password: claimant.password);
      await h.go('/');
      await h.push('/book/$printedId');
      await h.tap(find.text('Bu kitabın yazarı mısınız? Hak talebinde bulunun'));
      await h.typeIn('Hak talebi açıklaması', 'kısa');
      await h.dismissKeyboard();
      await h.tap(find.text('HAK TALEBİNİ GÖNDER'));
      await h.waitFor(find.text('Hak talebi açıklaması 20–3000 karakter olmalıdır.'));
      await h.typeIn('Hak talebi açıklaması', 'Bu kitabın yazarıyım; yayınevi sözleşmemi paylaşabilirim.');
      await h.dismissKeyboard();
      await h.tap(find.text('HAK TALEBİNİ GÖNDER'));
      await h.waitFor(find.textContaining('Yazar hak talebiniz inceleniyor'));
      await h.login(adminEmail);
      await h.go('/');
      await h.push('/admin/printed-books');
      await h.waitFor(find.text('Yazar hak talepleri'));
      await h.tap(inPanel('@${claimant.username}', find.text('ONAYLA')));
      await h.settle(4);
      if (find.byType(AlertDialog).evaluate().isNotEmpty) await h.dialogTap('Onayla');
      await h.waitUntil(
        () async => await h.dbCount('bookclaims', {'status': 'APPROVED', 'claimantId': Harness.oid(claimant.id)}) == 1,
        what: 'claim approved',
      );
      await h.login(claimant.email, password: claimant.password);
      await h.go('/');
      await h.push('/book/$printedId');
      await h.waitFor(find.text('Bölüm ekle / düzenle'));
      await h.shot('claim_approved');
    });

    await h.logout();
    h.finish();
  });
}
