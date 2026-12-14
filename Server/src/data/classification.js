// Bootstrap data only. Runtime choices always come from the database/API.
export const classificationSeed = {
  FORMAT: [
    ['roman', 'Roman'], ['oyku', 'Öykü'], ['kisa-kurgu', 'Kısa Kurgu'], ['siir', 'Şiir'],
    ['halk-edebiyati', 'Halk Edebiyatı'], ['tiyatro', 'Tiyatro'], ['senaryo', 'Senaryo'],
    ['deneme', 'Deneme'], ['masal', 'Masal'], ['fabl', 'Fabl'], ['mektup', 'Mektup'],
    ['gunluk', 'Günlük'], ['destan', 'Destan'], ['soylesi-sohbet', 'Söyleşi / Sohbet'],
    ['aforizma', 'Aforizma'], ['cizgi-roman', 'Çizgi Roman'], ['grafik-roman', 'Grafik Roman'],
    ['arastirma-inceleme', 'Araştırma / İnceleme'], ['biyografi', 'Biyografi'],
    ['otobiyografi', 'Otobiyografi'], ['ani', 'Anı'], ['diger', 'Diğer'],
    ['resimli-kitap', 'Resimli Kitap'], ['etkinlik-kitabi', 'Etkinlik Kitabı'],
    ['rehber', 'Rehber'], ['atlas', 'Atlas'], ['fotograf-kitabi', 'Fotoğraf Kitabı'],
  ],
  FICTION: [
    ['fantastik', 'Fantastik'], ['bilim-kurgu', 'Bilim Kurgu'], ['gizem', 'Gizem'],
    ['gerilim', 'Gerilim'], ['polisiye', 'Polisiye'], ['korku', 'Korku'],
    ['ask-romantik', 'Aşk / Romantik'], ['macera', 'Macera'], ['aksiyon', 'Aksiyon'],
    ['dram', 'Dram'], ['tarihi-kurgu', 'Tarihî Kurgu'], ['genclik-kurgusu', 'Gençlik Kurgusu'],
    ['psikolojik-kurgu', 'Psikolojik Kurgu'], ['mizah-komedi', 'Mizah ve Komedi'],
    ['paranormal', 'Paranormal'], ['distopya', 'Distopya'], ['utopya', 'Ütopya'],
    ['alternatif-tarih', 'Alternatif Tarih'], ['edebi-kurgu', 'Edebî Kurgu'],
    ['aile-yasam', 'Aile ve Yaşam'], ['savas-kurgusu', 'Savaş Kurgusu'],
  ],
  KNOWLEDGE: [
    ['psikoloji', 'Psikoloji'], ['felsefe', 'Felsefe'], ['tarih', 'Tarih'], ['bilim', 'Bilim'],
    ['teknoloji', 'Teknoloji'], ['girisimcilik', 'Girişimcilik'], ['ekonomi-finans', 'Ekonomi ve Finans'],
    ['toplum-sosyoloji', 'Toplum ve Sosyoloji'], ['siyaset', 'Siyaset'], ['hukuk', 'Hukuk'],
    ['egitim', 'Eğitim'], ['dilbilim', 'Dilbilim'], ['mitoloji', 'Mitoloji'], ['din-inanc', 'Din ve İnanç'],
    ['kisisel-gelisim', 'Kişisel Gelişim'], ['saglik', 'Sağlık'], ['spor', 'Spor'], ['gezi', 'Gezi'],
    ['yemek-gastronomi', 'Yemek ve Gastronomi'], ['sanat', 'Sanat'], ['doga-cevre', 'Doğa ve Çevre'],
    ['el-sanatlari', 'El Sanatları'], ['kultur', 'Kültür'], ['arastirma-inceleme', 'Araştırma ve İnceleme'],
    ['tarif', 'Tarif'],
  ],
  FEATURE: [
    ['seri-kurgu', 'Seri Kurgu'], ['alternatif-evren', 'Alternatif Evren'],
    ['etkilesimli-kurgu', 'Etkileşimli Kurgu'], ['sohbet-kurgusu', 'Sohbet Kurgusu'],
    ['oyun-evreni-kurgusu', 'Oyun Evreni Kurgusu'], ['hayran-kurgusu', 'Hayran Kurgusu (Fanfiction)'],
    ['gorsel-roman', 'Görsel Roman'], ['oyunlastirilmis-kurgu', 'Oyunlaştırılmış Kurgu'],
    ['gorsel-anlatim', 'Görsel Anlatım'], ['lirik-anlatim', 'Lirik Anlatım'],
    ['siirsel-anlatim', 'Şiirsel Anlatım'], ['sembolik-anlatim', 'Simgesel Anlatım'],
    ['aciklayici-anlatim', 'Açıklayıcı Anlatım'], ['soru-cevap', 'Soru ve Cevap'],
    ['etkinlik-temelli', 'Etkinlik Temelli'], ['otobiyografik-anlatim', 'Otobiyografik Anlatım'],
    ['mektuplarla-anlatim', 'Mektuplarla Anlatım'], ['gunluk-anlatimi', 'Günlük Biçiminde Anlatım'],
    ['geriye-donus', 'Geriye Dönüş'], ['diyalog-agirlikli', 'Diyalog Ağırlıklı'],
    ['mizahi-anlatim', 'Mizahi Anlatım'], ['coklu-bakis-acisi', 'Çoklu Bakış Açısı'],
    ['bilinc-akisi', 'Bilinç Akışı'], ['ic-monolog', 'İç Monolog'],
    ['belgeye-dayali-anlatim', 'Belgeye Dayalı Anlatım'], ['cerceve-anlati', 'Çerçeve Anlatı'],
    ['deneysel-anlatim', 'Deneysel Anlatım'], ['epizodik-anlatim', 'Epizodik Anlatım'],
    ['gozleme-dayali-anlatim', 'Gözleme Dayalı Anlatım'], ['karsilastirmali-anlatim', 'Karşılaştırmalı Anlatım'],
    ['ogretici-anlatim', 'Öğretici Anlatım'], ['ilk-okuma-anlatimi', 'İlk Okumaya Uygun Anlatım'],
    ['manzum-anlatim', 'Manzum Anlatım'], ['hitap-anlatimi', 'Bir Kişiye Hitap Eden Anlatım'],
    ['birinci-kisi-anlatimi', 'Birinci Kişi Anlatımı'], ['cocuk-bakis-acisi', 'Çocuk Bakış Açısı'],
    ['masalsi-anlatim', 'Masalsı Anlatım'], ['ozlu-anlatim', 'Özlü Anlatım'],
    ['epik-tiyatro', 'Epik Tiyatro'], ['coklu-zaman-kurgusu', 'Çoklu Zaman Kurgusu'],
    ['ornek-olay-anlatimi', 'Örnek Olaylarla Anlatım'], ['kavramsal-tartisma', 'Kavramsal Tartışma'],
    ['okura-hitap', 'Okura Hitap'], ['sesli-ogeler', 'Sesli Öğeler'],
    ['hareketli-sayfalar', 'Hareketli Sayfalar'], ['isikli-ogeler', 'Işıklı Öğeler'],
  ],
  // One value per book. The slug `genel-okur` is kept so books already marked with it now read "Herkes".
  AUDIENCE: [['cocuk', 'Çocuk'], ['cocuk-genc', 'Çocuk–Genç'], ['genc', 'Genç'], ['genc-yetiskin', 'Genç Yetişkin'], ['yetiskin', 'Yetişkin'], ['genel-okur', 'Herkes']],
  WARNING: [
    ['siddet', 'Şiddet'], ['korkutucu-icerik', 'Korkutucu İçerik'], ['cinsel-icerik', 'Cinsel İçerik'],
    ['kendine-zarar', 'Kendine Zarar Verme'], ['bagimlilik', 'Bağımlılık'],
    ['ayrimcilik', 'Ayrımcılık'], ['agir-dil', 'Ağır Dil'],
  ],
};

// Starter tags so the tag field has suggestions on a new database. Authors' own tags join them as they are used;
// these are motifs, not genres (genres are chosen separately).
export const starterTags = [
  'İlk Aşk', 'Zaman Yolculuğu', 'İstanbul', 'Aile', 'Dostluk', 'Yalnızlık', 'Göç', 'Savaş',
  'Ejderhalar', 'Sırlar', 'Yol Hikâyesi', 'Okul', 'Köy Hayatı', 'İntikam', 'Yapay Zekâ', 'Anılar',
];
