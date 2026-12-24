import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/user.js';
import { isUsernameAvailable } from './usernameService.js';
import { getOrCreateConversation, sendMessage } from './messageService.js';

const USERNAME = 'Betik';
const EMAIL = 'admin@betik.digital';
export const BETIK_AVATAR = '/images/logo/betik-profil.png';

export const welcomeText = user => {
  const firstName = (user.fullName || '').trim().split(/\s+/)[0] || user.username;
  return `Merhaba ${firstName}, Betik'e hoş geldin! 🎉

Burada kitap okuyabilir, kendi kitabını bölüm bölüm yazabilir, okurlar ve yazarlarla tanışabilirsin. İlk bakışta gözden kaçabilecek birkaç özelliği senin için topladık:

🖍️ Satırın altını arkadaşın için çiz
Okurken bir cümleyi seç. Onu alıntı olarak kaydedebilir ya da "Arkadaşa çiz" ile takip ettiğin kişilere gösterebilirsin. O bölümü açtıklarında satırı altı çizili görürler.

💬 Paragrafa not düş
Her paragrafın sonundaki konuşma balonundan o paragrafa yorum yazabilirsin. "Özel" seçersen yorumu yalnızca sen ve seçtiğin kişiler görür.

🔖 Kaldığın paragrafı işaretle
Paragrafın başındaki "Ayraç koy" düğmesine bas; kitabı yeniden açtığında tam oradan devam et.

🔔 Takip etmeden haberdar ol
Bir yazarın profilinde "Zili aç" dersen yeni kitap ve bölümlerini kaçırmazsın.

📚 Rafındaki kitapları da ekle
Basılı Kitaplar'da okuduğun kitabı bul, puanla ve profilindeki kitaplığına ekle.

🚪 Odalara uğra
Odalar, bir konu ya da kitap etrafında birlikte yazılan ortak sayfalardır. Birine gir, sen de düşünceni yaz.

⭐ Okudukça puan kazan
Okuduğun her dakika 1 puan getirir. Sıranı Aktiflik Tablosu'nda görebilirsin.

Nereden başlayacağını bilmiyorsan Keşfet'ten bir kitap seç ve ilk cümleni çiz.

Keyifli okumalar!
Betik`;
};

/**
 * The site's own account. Created once, on the first start that finds none; afterwards it is an ordinary
 * record that admins may edit. The password is random and never shown: the owner sets one through
 * "Şifremi unuttum" when the mailbox exists.
 */
export async function ensureBetikAccount() {
  // It only sends messages, so it never keeps admin rights (it was first created with them).
  await User.updateOne({ isOfficial: true, role: 'ADMIN' }, { $set: { role: 'USER' } });
  const existing = await User.findOne({ isOfficial: true });
  if (existing) return existing;
  // Someone else's account is never taken over, even if it already uses this name or address.
  if (!await isUsernameAvailable(USERNAME) || await User.exists({ email: EMAIL })) throw new Error('Betik hesabının adı veya e-postası kullanımda.');
  try {
    return await User.create({
      username: USERNAME, fullName: 'Betik', email: EMAIL, isOfficial: true, isVerified: true,
      password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12),
      bio: "Betik'in resmî hesabı.",
      profilePicture: `${(process.env.CLIENT_URL || '').replace(/\/+$/, '')}${BETIK_AVATAR}`,
      privacySettings: { allowMessages: 'none' },
    });
  } catch (error) {
    // Two servers starting together: the unique name lets only one of them create it.
    const created = error?.code === 11000 && await User.findOne({ isOfficial: true });
    if (created) return created;
    throw error;
  }
}

/**
 * Sends the welcome message once to an account created with `welcomePending`. It never throws, so a
 * failure cannot break sign-up or login; the mark is put back and the next login tries again.
 */
export async function sendPendingWelcome(user) {
  if (!user?.welcomePending) return;
  try {
    const claimed = await User.updateOne({ _id: user._id, welcomePending: true }, { $set: { welcomePending: false } });
    if (!claimed.modifiedCount) return;
    try {
      const betik = await ensureBetikAccount();
      const conversation = await getOrCreateConversation(betik._id, user._id);
      await sendMessage(betik._id, { conversationId: conversation._id, content: welcomeText(user) });
    } catch (error) {
      await User.updateOne({ _id: user._id }, { $set: { welcomePending: true } });
      throw error;
    }
  } catch { console.error('BETIK_WELCOME_FAILED'); }
}
