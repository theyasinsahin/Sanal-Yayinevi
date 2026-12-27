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
    title: 'Yazımı tamamlandı olarak işaretle',
    message: 'Okurlar ve yayınevleri kitabı “Tamamlandı” olarak görür. Okumaya devam ederler; sen de bölümleri düzenleyebilirsin. Bu işaret geri alınamaz.',
    confirmLabel: 'Evet, tamamlandı',
  },
};
