export const TARGET_LABELS = {
  COMMENT: 'Yorum', PARAGRAPH_COMMENT: 'Paragraf yorumu', QUOTE: 'Alıntı', QUOTE_COMMENT: 'Alıntı yorumu', SESSION_ENTRY: 'Oda yazısı',
  PRINTED_READING: 'Basılı kitap değerlendirmesi', CHAPTER: 'Bölüm', BOOK: 'Kitap', SESSION: 'Oda', PROFILE: 'Profil', MESSAGE: 'Mesaj',
};

export const REASON_LABELS = {
  SPAM: 'İstenmeyen içerik veya reklam', HARASSMENT: 'Hakaret, taciz veya zorbalık', HATE: 'Nefret söylemi', SEXUAL: 'Cinsel içerik',
  VIOLENCE: 'Şiddet veya tehdit', PERSONAL_INFO: 'Kişisel bilgi paylaşımı', MINOR_SAFETY: 'Çocuk güvenliği', COPYRIGHT: 'Telif hakkı ihlali', OTHER: 'Başka bir neden',
};

export const CATEGORY_LABELS = { ...REASON_LABELS, PROFANITY: 'Küfür', THREAT: 'Tehdit', SELF_HARM: 'Kendine zarar verme' };

export const SOURCE_LABELS = { AUTO_LEXICON: 'Sözlük filtresi', AUTO_PII: 'Kişisel veri bulucu', AUTO_LLM: 'Otomatik sınıflandırma', USER_REPORT: 'Kullanıcı şikayeti' };

export const SEVERITY_LABELS = { LOW: 'düşük', MEDIUM: 'orta', HIGH: 'yüksek', CRITICAL: 'kritik' };

export const RESOLUTION_LABELS = { APPROVED: 'Uygun bulundu', REMOVED: 'Kaldırıldı', RESTORED: 'Geri getirildi' };
