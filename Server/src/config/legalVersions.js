// Versioned placeholders. TODO(HUKUK): a lawyer writes the final texts; every change needs a new version,
// because the accepted version is stored with the purchase.
export const LEGAL_DOCUMENTS = Object.freeze({
  PRE_INFORMATION: Object.freeze({ version: 'taslak-2026-12-27', title: 'Ön bilgilendirme formu ve abonelik koşulları',
    body: 'TODO(HUKUK): Ön bilgilendirme formu, mesafeli satış sözleşmesi ve abonelik koşulları henüz yazılmadı. Bu bir yer tutucudur, hukuki metin değildir.' }),
  WITHDRAWAL_WAIVER: Object.freeze({ version: 'taslak-2026-12-27', title: 'Hizmetin hemen başlaması ve cayma hakkı',
    body: 'TODO(HUKUK): Dijital hizmetin hemen başlaması ve cayma hakkı istisnası (Mesafeli Sözleşmeler Yönetmeliği md. 15/ğ) metni henüz yazılmadı. Bu bir yer tutucudur, hukuki metin değildir.' }),
});
export const PURCHASE_CONSENTS = Object.freeze(['PRE_INFORMATION', 'WITHDRAWAL_WAIVER']);

// Asked again for every publisher and stored with the request.
export const DOSSIER_CONSENT = Object.freeze({ version: 'taslak-2026-12-27', title: 'Kitap dosyasının yayınevine aktarılması',
  body: 'TODO(KVKK): Yazarın kitap dosyasının seçtiği yayınevine aktarılmasına ilişkin aydınlatma ve açık rıza metni henüz yazılmadı. Bu bir yer tutucudur, hukuki metin değildir.' });
