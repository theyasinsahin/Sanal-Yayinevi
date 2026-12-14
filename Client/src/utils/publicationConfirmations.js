// Texts for the publication status confirmations shown on the writing desk and the book page.
export const publicationConfirmations = {
  WRITING: {
    title: 'Kitabı yayınla',
    message: 'Kitabın herkese görünür olacak. Okuyucular gizlemediğin bölümleri okuyabilir; istediğin zaman yeniden taslağa çekebilirsin.',
    confirmLabel: 'Evet, yayınla',
  },
  DRAFT: {
    title: 'Taslağa çek',
    message: 'Kitap yayından kaldırılıp taslağa çekilecek. Okuyucular artık kitabı göremez.',
    confirmLabel: 'Evet, taslağa çek',
    tone: 'danger',
  },
  COMPLETED: {
    title: 'Destek fonuna başvur',
    message: 'Başvuru için kitabın yazımı tamamlandı olarak işaretlenir; okurlar kitabı okumaya devam eder. Kampanya açılana kadar bölümleri düzenleyebilirsin. Destek kampanyası sürerken bölümler ve kitap bilgileri kilitlenir, çünkü basılacak metin sabittir.',
    confirmLabel: 'Devam et',
  },
};
