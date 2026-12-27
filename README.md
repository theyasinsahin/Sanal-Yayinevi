# 🪶 Betik - Dijital Yayıncılık Platformu

WSL2 + Docker ile yerel geliştirme ve izole CI kurulumu için [geliştirme rehberi](docs/docker-development.md).

Betik, yazarların kitaplarını dijital ortamda yazıp yayımlayabildiği, okurların bu kitapları ücretsiz okuyup yorumlayabildiği bir platformdur.

![Project Status](https://img.shields.io/badge/Status-Development-orange)
![License](https://img.shields.io/badge/License-MIT-blue)

## 🚀 Proje Hakkında

Yazarlar eserlerini bölüm bölüm yayımlar, okurların ilgisini görür ve yazımı tamamladıklarında eserlerini tamamlandı olarak işaretler. Yayınevi hesapları herkese açık eserleri ayrı bir portaldan inceler.

**Ödeme durumu:** Betik şu anda ödeme almaz. Kitap desteği, ön sipariş ve basım fonu 26 Aralık 2026'da kaldırıldı; belgeleri [arşivde](docs/archive/print-funding.md), kodu `archive/print-funding-2026-12` etiketindedir. Yerine gelen abonelik paketleri yazıldı, ama yalnız iyzico sandbox ile çalışır ve üretimde kapalıdır.

### Öne Çıkan Özellikler

- **🎨 Füturistik UI/UX:** Glassmorphism tasarım dili, yumuşak gradyanlar ve modern animasyonlar.
- **🔄 Ayrı yaşam döngüleri:** Dijital yayın ve yazım tamamlanması birbirinden bağımsızdır.
- **📖 Gelişmiş Okuma Modu:** Gerçekçi sayfa çevirme efekti ve odaklanmış okuma deneyimi.
- **🛡️ Yönetim Paneli:** Kullanıcı, içerik ve başvuruların yönetildiği admin paneli.

---

## 🛠️ Teknolojiler (Tech Stack)

### Frontend

- **Core:** React.js (Hooks, Context API)
- **Data Fetching:** Apollo Client (GraphQL)
- **Styling:** Pure CSS3 (CSS Variables, Flexbox/Grid, Glassmorphism)
- **Routing:** React Router DOM v6
- **Icons:** Material UI Icons

### Backend

- **Runtime:** Node.js & Express
- **API:** GraphQL (Apollo Server)
- **Database:** MongoDB & Mongoose ORM
- **Auth:** JWT (JSON Web Tokens)
- **Media:** Cloudinary (Görsel optimizasyonu için)

---

## 🏗️ Veritabanı Mimarisi

Mevcut ana koleksiyonlar korunur:

1.  **Users:** Kullanıcı rolleri (`ADMIN`, `PUBLISHER`, `USER`), kayıtlı kitaplar, takipçiler. Yayınevi sahipleri için [portal ve yetki açıklamaları](docs/publisher-portal.md).
2.  **Books:** `digitalStatus` ve `writingStatus` ayrıdır. Eski `status` alanı uyumluluk için korunur.
3.  **Chapters & Comments:** Kitap içeriği ve etkileşimler.

Kaldırılan basım fonunun koleksiyonları (`transactions`, `fundingcampaigns`, `fundingpayments` ve diğerleri) uygulama tarafından okunmaz ve otomatik silinmez. Yedek alma ve elle silme: `npm --prefix Server run archive:print-funding` (varsayılan olarak yalnız rapor verir).

---

## ⚙️ Kurulum ve Çalıştırma

Projeyi yerel ortamınızda çalıştırmak için aşağıdaki adımları izleyin.

### Gereksinimler

- Node.js **26.x** ve npm **11.x**. Yerel hedef sürümler: **Node.js 26.13.0 / npm 11.13.0**; `.node-version` ve `packageManager` alanları bu sürümlerle eşleşir.
- MongoDB replica set veya mongos; tek düğümlü standalone sunucu transaction desteklemez.

### Kurulum

```powershell
npm.cmd --prefix Server ci
npm.cmd --prefix Client ci
```

Backend için `Server/.env` içinde ayrı test ortamına ait `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` ve mevcut medya/e-posta ayarlarını yapılandırın. Canlı ödeme anahtarı eklemeyin. Gerçek üretim veritabanında migration veya veri sıfırlama çalıştırmayın.

İki ayrı terminalde:

```powershell
npm.cmd --prefix Server start
```

```powershell
npm.cmd --prefix Client start
```

Sunucu başlangıç hataları, `doctor` komutu, ortam dosyalarının önceliği ve
MongoDB bağlantı kontrolleri: [Sunucuyu başlatma kılavuzu](docs/server-startup.md).

Testler: [test kılavuzu](docs/testing.md). Kaynak güvenlik denetimi, kalan riskler ve canlı ön koşulları: [güvenlik raporu](docs/security/SECURITY_AUDIT_TR.md), [test sonuçları](docs/security/SECURITY_TEST_RESULTS_TR.md), [operasyon kılavuzu](docs/security/SECURITY_OPERATIONS_TR.md).

Kitap yazma/yayınlama, mobil editör, bildirim ve mesaj araması düzenlemeleri: [akış raporu](docs/book-authoring-reader-report.md). Son toplu kontroller ve dal güncellemesi: [3 Kasım teslim kaydı](docs/release-readiness-2026-11-03.md).

Okur analizi, yapay zekâ ön değerlendirmesi ve içerik denetimi (yapay zekâ varsayılan olarak kapalıdır): [okur analizi](docs/reader-insights.md), [ön değerlendirme](docs/manuscript-review.md), [içerik denetimi](docs/content-moderation.md).

Paketler ve yayınevleri (hepsi varsayılan olarak kapalıdır): [abonelik paketleri](docs/subscriptions.md), [Yazar paketi](docs/author-package.md), [odalar](docs/session-access.md), [haftalık karne](docs/weekly-report.md), ["Basılsa alırım"](docs/print-interest.md), [yayınevi teklifleri](docs/publisher-offers.md), [yılın özeti](docs/year-in-review.md). Açmadan önce bekleyenler: [hukuk, KVKK ve muhasebe listesi](docs/legal-todo.md).

Bölümlere MP3 müzik ekleme, yerel demo ve Cloudinary kurulumu: [bölüm müziği](docs/chapter-music.md).

Vercel frontend / Render backend ile Google girişinde `GOOGLE_CSRF_FAILED` için [aynı-origin callback kurulumu](docs/google-login-production-fix.md).

Betik © 2026 - Tüm Hakları Saklıdır.
