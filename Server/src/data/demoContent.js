// Local demo content for visually reviewing every screen. Development only.
// All people, books, texts and ISBNs are fictional; nothing here is real data.
// Images are public-domain paintings downloaded by docker/fetch-demo-covers.py.
const img = name => `/dev-covers/${name}.jpg`;

export const demoEmailDomain = 'betik-ornek.test';

export const people = [
  { key: 'aylin', username: 'aylin.demir', fullName: 'Aylin Demir', role: 'USER', avatar: 'a-bernier', salon: true,
    bio: 'Liman kentlerinde büyüdüm; hikâyelerimde sis, tuz ve eski mektuplar eksik olmaz. Edebî romanlar yazıyorum.' },
  { key: 'kerem', username: 'kerem.yildiz', fullName: 'Kerem Yıldız', role: 'USER', avatar: 'a-promayet', salon: true,
    bio: 'Gündüz muhasebeci, gece polisiye yazarı. Her cinayetin bir defteri olduğuna inanırım.' },
  { key: 'selin', username: 'selin.arslan', fullName: 'Selin Arslan', role: 'USER', avatar: 'a-suzanne', salon: true,
    bio: 'Deneme ve mektup yazarım. Okumak, başkasının odasına bir süre misafir olmaktır.' },
  { key: 'mert', username: 'mert.kaya', fullName: 'Mert Kaya', role: 'USER', avatar: 'a-lemaistre',
    bio: 'Mühendis, bilim kurgu okuru. Uzaya gitmeden önce komşunun çayını içmeye çalışıyorum.' },
  { key: 'deniz', username: 'deniz.acar', fullName: 'Deniz Acar', role: 'USER', avatar: 'a-scriverius',
    bio: 'Tarih öğretmeni. Unutulmuş insanların günlük hayatını anlatmayı seviyorum.' },
  { key: 'ela', username: 'ela.sezer', fullName: 'Ela Sezer', role: 'USER', avatar: 'a-breyer',
    bio: 'Masal anlatıcısı. Çocuklar için, bir de çocukluğunu kaybetmemiş büyükler için yazıyorum.' },
  { key: 'baris', username: 'baris.tan', fullName: 'Barış Tan', role: 'USER', avatar: 'a-titus',
    bio: 'Yılda yetmiş kitap okumaya çalışan, yarısını bitiremeyen bir okur.' },
  { key: 'cem', username: 'cem.aydin', fullName: 'Cem Aydın', role: 'USER', avatar: null,
    bio: 'Kitap kenarlarına not almayı bırakamıyorum.' },
  { key: 'nehir', username: 'nehir.ozkan', fullName: 'Nehir Özkan', role: 'USER', avatar: 'a-dihau',
    bio: 'Gece vardiyası hemşiresi. Otobüste ve nöbette okurum.' },
  { key: 'zeynep', username: 'zeynep.korkmaz', fullName: 'Zeynep Korkmaz', role: 'USER', avatar: null,
    bio: 'Edebiyat öğrencisi. Alıntı defterim üçüncü cildinde.' },
  { key: 'onur', username: 'onur.cetin', fullName: 'Onur Çetin', role: 'USER', avatar: null, privateProfile: true,
    bio: 'Profilim gizli; yalnızca okuyorum.' },
  { key: 'golge', username: 'golge.yayinlari', fullName: 'Gölge Yayınları', role: 'PUBLISHER', avatar: null,
    bio: 'Yeni sesleri raflara taşıyan bağımsız yayınevi. (Örnek hesap)' },
];

// follows: [follower, followed]
export const follows = [
  ['baris', 'aylin'], ['baris', 'kerem'], ['baris', 'selin'], ['cem', 'aylin'], ['cem', 'mert'],
  ['nehir', 'aylin'], ['nehir', 'selin'], ['nehir', 'ela'], ['zeynep', 'selin'], ['zeynep', 'aylin'], ['zeynep', 'deniz'],
  ['onur', 'kerem'], ['onur', 'mert'], ['aylin', 'selin'], ['selin', 'aylin'], ['kerem', 'aylin'], ['mert', 'kerem'],
  ['deniz', 'aylin'], ['ela', 'selin'], ['aylin', 'baris'], ['golge', 'aylin'], ['golge', 'selin'],
];

export const books = [
  {
    key: 'liman', author: 'aylin', title: 'Sisin Ardındaki Liman', cover: img('limanin-sisi'), status: 'COMPLETED', daysAgo: 52,
    format: 'roman', genres: ['edebi-kurgu', 'dram'], features: ['geriye-donus', 'ic-monolog'], audience: 'yetiskin',
    description: 'Yıllar sonra memleketine dönen bir çevirmen, babasından kalan kayıkhanede kimsenin açmadığı bir sandık bulur. Sandığın içinde, hiç gönderilmemiş kırk mektup vardır.',
    views: 4820, likes: 312, shares: 41,
    chapters: [
      { title: 'Dönüş', text: `
Vapur iskeleye yanaştığında sis öyle yoğundu ki Nalan karşı kıyıyı değil, kendi çocukluğunu görüyormuş gibi hissetti. Bavulunu kaldırıma bıraktı, yıllardır unuttuğunu sandığı tuz kokusunu bir nefeste içine çekti.

Kasabanın saati hâlâ on dakika geri kalıyordu. Çay ocağındaki yaşlı adam onu tanımadı, tanımasın diye de bir şey söylemedi. Bazı şehirler, geri dönenlere soru sormayı kendilerine yakıştırmazdı.

Kayıkhanenin kapısı mühürlenmemişti ama paslı asma kilit, babasının ölümünden bu yana kimsenin eşiği aşmadığını açıkça söylüyordu. Anahtar, annesinin eski bir çay bardağının altında duruyordu; tıpkı kırk yıl önce olduğu gibi.` },
      { title: 'Sandık', text: `
İçerisi nemden şişmiş ahşabın ve eski vernik kokusuyla doluydu. Duvarda babasının ördüğü ağlar asılıydı, hepsi aynı ustalıkla düğümlenmişti. Nalan, yalnızca elleri olan bir adamın bütün sözlerini ağlara bıraktığını düşündü.

Sandık en alttaki rafta, bir branda örtüsünün altındaydı. Kilidi yoktu; belki de babası kimsenin açmayacağından o kadar emindi ki gerek görmemişti. Kapağı kaldırdığında içeriden lavanta ve eski kâğıt kokusu yükseldi.

Mektuplar özenle dizilmişti, hepsinin üzerinde aynı yazıyla bir isim: Nalan. Zarflar yapıştırılmış, pullanmış ama hiçbiri postalanmamıştı. En üstteki, annesinin öldüğü yılın tarihini taşıyordu.` },
      { title: 'İlk mektup', text: `
“Kızım, bugün hava çok sisli, vapurlar seferden kalktı. Sen yokken kayıkhaneyi toparlamaya çalışıyorum ama her ağı çözdüğümde seni hatırlıyorum, çünkü sen her şeyi düğümlemeyi bana öğrettin.”

Nalan mektubu iki kez okudu, sonra üçüncü kez okumak yerine pencereyi açtı. Dışarıda martılar, görünmeyen bir geminin sesine doğru tek tek uçuyordu. Hiç göndermediği mektubu yazmak, babasının sessizliğini söylemenin tek yoluydu belki.

Kırk mektup, kırk ayrı sis günü anlatıyordu. Ve Nalan, hiçbirinin cevabını yazamayacağını bile bile, ilk kez kendi çocukluk defterini bavulundan çıkardı.` },
      { title: 'Eski iskele', text: `
Sabah erkenden iskeleye indi. Balıkçılar ağlarını topluyor, çaycı semaverini yeni yeni ısıtıyordu. Nalan, babasının mektuplarını çantasında taşıyordu; sanki bir şeyi bırakırsa fazla hafifleyecekmiş gibi.

“Sen Rıza usta’nın kızısın,” dedi yaşlı adam sonunda. “Seni gözlerinden tanıdım, aynı bakıyorsun.” Nalan ilk kez o kasabada tanındığı için ağlamak istedi, ama ağlamadı; sadece çayını içti.

Liman yavaş yavaş sisin ardından çıkıyordu. Direkler, halatlar, bir tekne, bir martı. Her şey ilk kez görülüyormuş gibi netleşti ve Nalan, geri dönmenin bazen yeniden başlamak olduğunu anladı.` },
    ],
  },
  {
    key: 'mektuplar', author: 'selin', title: 'Kış Mektupları', cover: img('kis-mektuplari'), status: 'WRITING', daysAgo: 30,
    format: 'mektup', genres: ['edebi-kurgu', 'aile-yasam'], features: ['mektuplarla-anlatim', 'birinci-kisi-anlatimi'], audience: 'genel-okur',
    description: 'Kar yağan bir kasabada, iki kız kardeşin yıllar boyunca birbirine yazdığı mektuplar. Her mektup, söylenemeyenin sınırında durur.',
    views: 1930, likes: 144, shares: 12,
    chapters: [
      { title: 'Birinci mektup', text: `
Sevgili Lale, soba bu sabah da geç yandı. Sen buradayken evin ısındığını sanırdım, meğer ısıtan senmişsin; şimdi her odada bir yer boş, her boşluk senin adını taşıyor.

Dün gece kar başladı. Sokak lambasının altında uzun uzun yağdı, biz çocukken olduğu gibi. Pencereye bir şey yazmak istedim ama parmağımı buğuya götürürken adının ilk harfinde durakladım.

Annem hâlâ sorduğunda “mektup geldi mi” diye gülüyorum. Gelmedi, ama bu mektup gidecek; ve sen okuduğunda bu satırlardaki kar çoktan erimiş olacak.` },
      { title: 'Cevap', text: `
Sevgili Nehir, mektubun bana şehrin gürültüsünün ortasında ulaştı. Tramvay geçerken okudum; her kelime, kasabanın sessizliğiyle çarpışıp bende bir yerlerde dağıldı.

Burada kimse kimseye bakmıyor. Herkes bir yere yetişiyor ve yetiştiği yerin adını bilmiyor. Sana bunu yazarken içimden bir şey, “gel, hepsini bırak” diyor; ama ben bırakamıyorum, çünkü bıraktığım her şey bir gün beni hatırlamayacak.

Soba için üzülme. Akşamları bir battaniye al, ocağın başında otur. Ben de bu akşam senin gibi oturacağım, kimsenin görmediği bir mutfakta.` },
      { title: 'Sessizlik', text: `
Üç ay geçti ve mektuplar seyrekleşti. Postacı artık kapıyı çalmadan geçiyor; ben de beklemekten vazgeçmeye başladım. Beklemek, ümidin en yorucu hâli.

Bugün eski defterini buldum. İçinde çocukken çizdiğimiz haritalar var: senin kıyın, benim dağım, ortada bir nehir. Nehrin adını hiç koymamışız; belki de ikimizin arasındaki mesafeye ad vermek istemedik.

Bu mektup sonuncusu olmayacak. Bunu yazarken pencerenin önünde kar yeniden başladı, ve ben ilk kez senin neden gittiğini anlıyorum.` },
    ],
  },
  {
    key: 'kat', author: 'kerem', title: 'Üçüncü Kat Cinayeti', cover: img('ucuncu-kat'), status: 'COMPLETED', daysAgo: 41,
    format: 'roman', genres: ['polisiye', 'gizem'], features: ['coklu-bakis-acisi', 'diyalog-agirlikli'], audience: 'yetiskin', warnings: ['siddet'],
    description: 'Eski bir apartmanın üçüncü katında bulunan ceset, bütün komşuları şüpheli yapar. Emekli müfettiş Fikret, kimsenin kimseyi tanımadığı bir binada herkesin bir yalanı olduğunu keşfeder.',
    views: 6110, likes: 428, shares: 77,
    chapters: [
      { title: 'Anahtar', text: `
Fikret Bey, ceketinin yakasını kaldırıp merdivenleri çıkarken apartmanın kokusunu tanıdı: rutubet, kızarmış soğan ve yıllanmış bir yalnızlık. Üçüncü kata vardığında genç komiser kapıda bekliyordu, yüzünde sabırsız bir bilmek isteği.

“Kapı içeriden kilitliymiş,” dedi komiser. “Anahtar ise cesedin cebinde.” Fikret kaşlarını hafifçe kaldırdı. Bu iki cümle, bir cinayetten çok bir bulmaca anlatıyordu.

Daire derli topluydu. Masada yarım kalmış bir çay, camın önünde solmuş bir sardunya. Ölü adamın elleri temizdi; temiz olmasa da cinayet ilk bakışta daha çabuk çözülürdü.` },
      { title: 'Komşular', text: `
İkinci kattaki Nermin Hanım, polisleri iki kez beklettikten sonra kapıyı açtı. “Ben o adamı pek tanımam,” dedi, ama sesi tanıdığını söylüyordu. Fikret, insanların en çok tanımadıklarını söylerken yalan söylediğini yıllar önce öğrenmişti.

Dördüncü kattaki üniversite öğrencisi, o gece müzik açtığını itiraf etti. “Kulaklıkla,” diye ekledi çabucak. Kimse kulaklıkla dinleyip bir cinayeti duymaz, ama herkes duymadığını söyler.

Bodrum katındaki kapıcı ise tek bir cümle etti: “Üçüncü katta ışık hep gece üçte yanardı.” Fikret not defterine “neden üç?” diye yazdı ve altını iki kez çizdi.` },
      { title: 'Gece üçte', text: `
Gece üçte apartmanın merdiven boşluğu bambaşka bir yer olur. Her basamak bir itiraf gibi gıcırdar, her kapının ardında nefes alan biri vardır. Fikret, o saatte bina boşalırken sessizce üçüncü kata çıktı.

Daireye girdiğinde ilk gördüğü, perdenin ardında yanıp sönen bir ışıktı. Karşı apartmandan biri el fenerini üç kez yakıp söndürüyordu. Sanki bir şey işaret ediyor, bir şeye cevap bekliyordu.

Fikret, ışığa üç kez karşılık verdi. Karşı pencerede bir gölge kıpırdadı, sonra perde sertçe kapandı. Cinayetin ilk gerçek ipucu o gece, karanlıkta yanıp sönmüştü.` },
      { title: 'İtiraf', text: `
Sabah olduğunda Fikret bütün komşuları kapıcı odasında topladı. Çaylar dağıtıldı, kimse konuşmadı. “Hepinizin bir sırrı var,” dedi sakince. “Ama yalnızca birinin sırrı bir insanı öldürdü.”

Nermin Hanım ilk ağladı. Kimseyi öldürmemişti ama ölen adamla otuz yıl önce evlenmek üzereydi; ve o gece, kapıdan içeri girip yalnızca “özür dilerim” demek istemişti. Anahtarı kapının altından kendisi atmıştı.

Fikret, cinayetin çok daha sıradan bir ihmalle çözüldüğünü artık biliyordu. Ama gerçeği söylemek için henüz erken olduğunu da biliyordu; çünkü gece üçteki ışığın sahibi hâlâ ortada yoktu.` },
    ],
  },
  {
    key: 'mars', author: 'mert', title: 'Kırk Gün Sonra Mars', cover: img('mars'), status: 'WRITING', daysAgo: 25,
    format: 'roman', genres: ['bilim-kurgu', 'macera'], features: ['seri-kurgu', 'birinci-kisi-anlatimi'], audience: 'genc',
    description: 'Kırk günlük yolculukta dört kişilik mürettebat yalnızca bir kuralı paylaşır: kimse Dünya’yı sormayacak. Ama gemi bilgisayarı, geride bıraktıkları şehirden mesaj almaya başlar.',
    views: 2740, likes: 198, shares: 23,
    chapters: [
      { title: 'Kalkış', text: `
Geri sayım bittiğinde gemi yerinden öyle bir kalktı ki içimdeki her şey bir an yerinde kalmak istedi. Penceremden Dünya küçüldü, önce bir ülke, sonra bir kıta, sonra mavi bir leke oldu.

Komutan Arda, kemerini çözmeden önce hepimize baktı. “Kırk gün,” dedi. “Hepimiz için aynı kırk gün.” Kimse gülmedi; çünkü hepimiz geride bir şey bırakmıştık ve bunu yüksek sesle söylemek yasaktı.

Ben, gemi mühendisi Mert olarak, ilk kez bu kadar çok sessizliği bu kadar küçük bir yere sığdırmanın mümkün olduğunu öğrendim.` },
      { title: 'İlk mesaj', text: `
On ikinci gün sabahı, bilgisayar tuhaf bir şekilde öksürdü. Ekranda bir satır belirdi: “Gelen mesaj: 1.” Gönderen alanı boştu, yani ya hatalıydı ya da imkânsızdı.

Mesajı birlikte açtık. Yalnızca dört kelime vardı: “Evdeki ışıklar yanıyor.” Dr. Leyla, titreyen sesiyle bunun bir parazit olduğunu söyledi, ama gözlerini ekrandan ayıramıyordu.

O gece hiçbirimiz uyuyamadık. Ben, kimin ışığının yandığını düşündüm; kimin evinde hâlâ birinin beni beklediğini, ve bunun mümkün olup olmadığını.` },
      { title: 'Sessiz hat', text: `
Mesajlar günde bir kez geliyordu, hep aynı saatte. Kırk günlük bir yolculukta, bir şeyin düzenli olması bile bir mucize gibi hissettiriyordu.

Arda mesajları toplantıda okumayı yasakladı. “Kimse kendi evini aramasın,” dedi. Ama herkes, gece vardiyasında ekranın başında bir şeyler bekliyordu; ben de dahil.

Yirmi dokuzuncu gün mesaj değişti. “Geri dönmeyin” yazıyordu. Ve ilk kez, gemiye gerçekten uzayda olduğumuzu hatırlatan bir sessizlik çöktü.` },
    ],
  },
  {
    key: 'fener', author: 'deniz', title: 'Fener Bekçisinin Defteri', cover: img('fener'), status: 'COMPLETED', daysAgo: 60,
    format: 'gunluk', genres: ['tarihi-kurgu', 'macera'], features: ['gunluk-anlatimi', 'epizodik-anlatim'], audience: 'genel-okur',
    description: 'Bir adadaki fenerde kırk yıl görev yapmış bekçinin tuttuğu günlükler: fırtınalar, kaybolan gemiler ve her gece yakılan bir ışığın hikâyesi.',
    views: 3350, likes: 241, shares: 29,
    chapters: [
      { title: 'Ocak, 1923', text: `
Bugün fener vardiyasına başladım. Merdiven yüz on yedi basamak; ilk gün hepsini saydım, bundan sonra saymayacağım. Çünkü bazı şeyler, sayıldıkça ağırlaşır.

Gece olunca ışığı yaktım. Denizde tek bir gemi bile yoktu ama yakmak zorundaydım; ışık, gelenler için değil, hiç gelmeyecek olanlar için de yanar.

Defterimin ilk sayfasına şunu yazıyorum: bir fener bekçisinin en büyük işi, karanlıkla barışmak değil, onu her akşam yeniden uyarmaktır.` },
      { title: 'Fırtına gecesi', text: `
Dalgalar bu gece kayalıkları öyle bir dövdü ki feneri titrettiğini sandım. Işığı korumak için iki kez merdiveni çıkıp indim, elim yanıp kabardı.

Saat birde ufukta bir direk belirdi, sonra yok oldu. Fener ışığını üç kez söndürüp yaktım; denizcilere “buradayım” demenin tek yolu bu. Karşılık gelmedi.

Sabaha karşı, kıyıya bir halat vurdu. İçimde bir şey yerinden oynadı: ben ışığı yakmıştım ama gemi, ışığa kavuşamamıştı. Bu bilgiyi yazmak, yaşamak kadar ağır.` },
      { title: 'Misafir', text: `
Bugün adaya bir çocuk geldi. Balıkçı teknesiyle, yanında bir kutu ve babasından bir mektupla. “Fener bekçisi ile kalacak,” demişler. Ben, kimseyle kalmayı bilmem.

Çocuk akşam sofrasında hiçbir şey sormadı. Yalnızca ışığı yakarken yanımda durdu, ve sönüp yanan ışığa bakarak bir şeyler mırıldandı. Anladım ki bu çocuk, karanlıktan korkmuyordu; yalnızlıktan korkuyordu.

Gece yatmadan önce ona merdivenleri saydırdım. Yüz on yedi dedi. Ben de ilk kez, bir sayının yalnızca bir sayı olmadığını anladım.` },
    ],
  },
  {
    key: 'masal', author: 'ela', title: 'Gece Yarısı Masalları', cover: img('masallar'), status: 'WRITING', daysAgo: 18,
    format: 'masal', genres: ['fantastik', 'aile-yasam'], features: ['masalsi-anlatim', 'ilk-okuma-anlatimi'], audience: 'cocuk',
    description: 'Her gece saat on ikiyi vurduğunda uyanan evdeki eşyalar, uyuyamayan bir kıza masal anlatır: kaybolan bir çorap, yalnız bir kaşık ve gökyüzüne mektup yazan bir saat.',
    views: 1620, likes: 167, shares: 18,
    chapters: [
      { title: 'Konuşan saat', text: `
Evin duvarındaki saat, gece on ikiyi vurduğunda öksürerek uyandı. “Hıh, bugün de kimse beni dinlemedi,” diye söylendi. Mutfaktaki kaşık sesini duydu ve masanın üstünden yuvarlanarak yanına geldi.

Küçük Elif, uykusu kaçtığı için yatağında gözlerini açık tutuyordu. Tam o sırada odaya bir tıkırtı doldu ve kapının aralığından kocaman bir çorabın gölgesi içeri süzüldü.

“Merhaba,” dedi çorap. “Ben, üç yıl önce kaybolan çoraplardan biriyim. Sana bir masal anlatabilir miyim?”` },
      { title: 'Çorabın masalı', text: `
Bir zamanlar, her sabah birlikte giyilen iki çorap varmış. Biri kırmızı, biri mavi. Ama ikisi de aynı ayağa uymaya çalıştıkları için hep kavga ederlermiş.

Bir gün yıkama makinesinin içinde yan yana dönerken, mavi çorap kırmızıya demiş ki: “Sen olmasan ben nerede dururdum?” Kırmızı çorap şaşırmış, çünkü hiç kimse ona böyle bir şey söylememiş.

Ertesi sabah kırmızı çorap kayıp çıkmış. Mavi çorap onu aramak için ev ev gezmiş. Sonunda, Elif’in yatağının altında birbirlerini bulmuşlar; ve bir daha hiç kavga etmemişler.` },
      { title: 'Yalnız kaşık', text: `
Gece ikinci gelen konuk, mutfaktaki yalnız kaşıktı. Takımının geri kalanı bir yemekte unutulmuş, o ise çekmecenin dibinde kalmış. “Ben bir şeyin yarısı değilim,” demiş kendi kendine.

Elif kaşığa bir şey söylemek istedi ama ne diyeceğini bilemedi. Sonunda yastığının altından küçük bir şeker çıkardı ve kaşığın içine bıraktı. “Hatırlanmak için bütün takımın içinde olmak gerekmez,” dedi.

Kaşık, o gece ilk kez parladı. Ve sabaha kadar çekmecede şarkı söyledi; ama şarkıyı yalnızca duvardaki saat duyabildi.` },
    ],
  },
  {
    key: 'okuma', author: 'selin', title: 'Yarım Kalan Okuma', cover: img('yarim-okuma'), status: 'COMPLETED', daysAgo: 70,
    format: 'deneme', genres: ['edebi-kurgu'], features: ['ic-monolog', 'ozlu-anlatim'], audience: 'genel-okur',
    description: 'Okumayı bırakmakla ilgili bir deneme dizisi: neden bazı kitaplar yarım kalır, neden yarım kalanlar daha çok hatırlanır?',
    views: 2280, likes: 189, shares: 34,
    chapters: [
      { title: 'Yer imi', text: `
Her okurun kitaplığında, ortasında bir yer imi bekleyen birkaç kitap vardır. Bu kitaplar suçluluk duygusunun en zarif hâlidir; ne atılabilir ne bitirilebilir.

Yarım kalan bir kitap, bitmemiş bir sohbet gibidir. Konuşulan her şeyden çok, konuşulamayanı hatırlarız. Belki de bu yüzden bir romanın son sayfaları unutulurken, bıraktığımız sayfa gözümüzün önünde kalır.

Yer imi dediğimiz küçük kâğıt parçası, aslında geri dönmeye dair bir sözdür. Hiçbir zaman tutulmayacağını bilsek de, o sözü bozmaya kıyamayız.` },
      { title: 'Bitirmek', text: `
Bir kitabı bitirmek, bir insanı uğurlamaya benzer. Son sayfayı kapattığında odada bir boşluk kalır; az önce kalabalık olan evin birdenbire sessizleşmesi gibi.

Bu yüzden bazıları, sevdikleri kitapları bilerek yarım bırakır. Son bölümü hep yarın okuyacakmış gibi yaşarlar; böylece kitap bitmez, ve onunla geçen zaman da.

Ben bunu yıllar boyu yaptım. Üç kitabım var, hepsi son otuz sayfada bekliyor. Onlar bitmediği sürece, bir yerlerde hâlâ yaşayan insanlar gibi hissediyorum.` },
      { title: 'Geri dönüş', text: `
Bir gün, sonunu okumadığın kitabı yeniden açarsın. Aradan yıllar geçmiştir, sen değişmişsindir; kitap ise aynı yerde, aynı cümlelerle seni bekler.

Artık eski okur değilsin, ve kitap da eski kitap değil. Aynı cümle, bu kez başka bir yere dokunur. Bunu fark ettiğinde anlarsın: bir kitabı bitirmek değil, ona dönebilmek önemliymiş.

Yarım kalan okumalar, bu yüzden en dürüst okumalardır. Bizi, bitmişlik iddiasından kurtarır; ve bize hep yeniden başlayabileceğimizi hatırlatır.` },
    ],
  },
  {
    key: 'yagmur', author: 'aylin', title: 'Ağustos Yağmuru', cover: img('agustos-yagmuru'), status: 'WRITING', daysAgo: 12,
    format: 'oyku', genres: ['edebi-kurgu', 'aile-yasam'], features: ['epizodik-anlatim'], audience: 'yetiskin',
    description: 'Bir yaz boyunca aynı sokakta geçen üç kısa öykü: kapıyı çalan yabancı, çatıdaki güvercin ve bir türlü gelmeyen yağmur.',
    views: 780, likes: 62, shares: 5,
    chapters: [
      { title: 'Yabancı', text: `
Öğleden sonra kapı çalındığında Meryem Hanım, yağmurun nihayet geldiğini sandı. Oysa kapıda sırılsıklam olmuş bir adam, elinde bir şemsiyeyle duruyordu; ve dışarıda bir damla yağmur yoktu.

“Yanlış adrese geldim,” dedi adam. “Ama şemsiyemi sizde unutabilir miyim?” Meryem Hanım ne diyeceğini bilemedi; şemsiyeyi aldı, adam teşekkür edip sokağın sonunda kayboldu.

O akşam şemsiye, portmantonun yanında durdu. Ertesi sabah, ilk kez yıllardır, sokağa çıkarken ona bakıp gülümsedi.` },
      { title: 'Güvercin', text: `
Çatıdaki güvercin üç gündür aynı noktada duruyordu. Mahallenin çocukları ona ad koydu, yaşlılar yem getirdi, ve kimse neden gitmediğini sormadı.

Dördüncü gün güvercin gitti. Çatıya baktığında Selim, orada küçük bir mektup buldu; yağmurdan korunsun diye bir cam kavanozun içindeydi. İçinde yalnızca şu yazıyordu: “Beni bekleyin.”

Mahalle o gün sessizce toplanıp çatıya bakmaya başladı. Kimse bilmiyordu kimi bekliyorlardı, ama herkes bir şeyin gelmesini istiyordu.` },
    ],
  },
  {
    key: 'sehir', author: 'mert', title: 'Yıldızsız Şehir', cover: img('yildizsiz-sehir'), status: 'DRAFT', daysAgo: 6,
    format: 'roman', genres: ['distopya', 'bilim-kurgu'], features: ['alternatif-evren'], audience: 'yetiskin', warnings: ['siddet'],
    description: 'Gökyüzünün hep ışıkla örtüldüğü bir şehirde yıldızları hatırlayan son kişi, bir gece çatıdan tek bir ışığın söndüğünü görür.',
    views: 120, likes: 9, shares: 0,
    chapters: [
      { title: 'Işık yasası', text: `
Şehrin her sokağında, gece olmasın diye yakılan lambalar vardı. Kimse karanlığı özlemiyor, çünkü kimse karanlığın nasıl bir şey olduğunu bilmiyordu.

Yirmi dördüncü bölgenin gözetmeni Aras, ilk kez bir lambanın titrediğini gördü. Işık bir an kısıldı, sonra yeniden yandı; ama o kısacık karanlık, ona unuttuğu bir şeyi hatırlattı.

Çatıya çıktığında yalnızca bir tek şeyi aradı: gökyüzünde, lambaların ardında, hâlâ bir yıldız var mıydı?` },
      { title: 'Taslak notları', text: `
Bu bölüm henüz taslak aşamasında. Aras’ın geçmişi, bölge gözetmenliğinin kuralları ve çatıdaki ilk karşılaşma burada genişletilecek.

Not: Şehrin ışık yasasını anlatan paragrafı daha sade yaz. Karanlığın yasaklanmasının gerekçesini bir sonraki bölüme sakla.` },
    ],
  },
  {
    key: 'piyano', author: 'deniz', title: 'Bir Piyanonun Anıları', cover: img('piyano'), status: 'COMPLETED', daysAgo: 38,
    format: 'ani', genres: ['aile-yasam', 'tarihi-kurgu'], features: ['cerceve-anlati', 'geriye-donus'], audience: 'genel-okur',
    description: 'Bir apartman dairesinde yarım yüzyıldır duran piyano, ona dokunan herkesi anlatır: gelinler, çocuklar, savaştan dönenler ve yıllarca kimsenin açmadığı bir kapak.',
    views: 2960, likes: 224, shares: 31,
    chapters: [
      { title: 'Kapak', text: `
Yıllarca kimse beni açmadı. Üzerime örtüler serildi, fotoğraf çerçeveleri dizildi, ama kapağımı kaldıran olmadı. Ben ise içimdeki tellerde unutulmuş bir şarkıyı bekledim.

Bir gün, küçük bir kız taburenin üstüne çıkıp kapağı araladı. Parmaklarını bir tuşa bastırdı; ve ben, elli yıl sonra ilk kez kendi sesimi duydum.

Kız o sesin nereden geldiğini anlamadı, ama gülümsedi. Ben de ona, bu evin bütün hikâyesini anlatmaya karar verdim.` },
      { title: 'Gelin', text: `
Beni bu eve, bir bahar sabahı getirdiler. Dört adam merdivenlerden terleyerek çıkarttı; evin hanımı kapıda, gözleri dolu, “dikkatli olun” diye tekrarladı.

O gün ilk kez bir gelinin parmaklarını hissettim. Hafif titriyordu; çalmak için değil, yalnızca dokunmak için. “Annem hep böyle bir şey isterdi,” diye fısıldadı.

Gelin yıllarca çaldı. Sonra çocuklar büyüdü, ev sessizleşti; ben yeniden bir köşede kaldım. Ama o ilk gün titreyen parmaklar, hâlâ tellerimde yaşıyor.` },
      { title: 'Son şarkı', text: `
Kız büyüdü ve evden ayrıldı. Ama gitmeden önce bir akşam çaldı; hiçbir notaya bakmadan, yalnızca hatırladıklarıyla. Evin pencereleri açıktı, mahalle onu dinledi.

Şarkı bittiğinde kimse alkışlamadı. Çünkü bazı sesler, alkıştan sonra daha az doğru olurdu. Kız kapağı yavaşça kapattı, bana baktı ve “hoşça kal,” dedi.

Ben hâlâ o evdeyim. Kapağımın üstünde bir fotoğraf, içimde bir şarkı var. Ve biliyorum ki biri geri döndüğünde, hiçbir şey eskisi gibi olmayacak; ama ilk tuşa basıldığında, her şey hatırlanacak.` },
    ],
  },
];

// [bookKey, chapterIndex, paragraphIndex, sentenceIndex] → quotes are cut verbatim from the chapter text
export const quotes = [
  { by: 'baris', at: ['liman', 0, 2, 0], note: 'Hepimizin bir kayıkhanesi var.', likes: ['cem', 'nehir', 'zeynep', 'aylin'], daysAgo: 20 },
  { by: 'zeynep', at: ['liman', 3, 2, 2], note: '', likes: ['baris', 'selin', 'nehir'], daysAgo: 14 },
  { by: 'nehir', at: ['mektuplar', 2, 0, 2], note: 'Kış gelince hep bunu düşünüyorum.', likes: ['zeynep', 'selin'], daysAgo: 9 },
  { by: 'cem', at: ['kat', 1, 0, 2], note: 'Polisiye notu: herkes yalan söyler.', likes: ['baris', 'kerem', 'onur'], daysAgo: 16 },
  { by: 'onur', at: ['kat', 3, 0, 1], note: '', likes: ['cem'], daysAgo: 7, privateQuote: true },
  { by: 'baris', at: ['mars', 0, 2, 0], note: '', likes: ['cem', 'mert'], daysAgo: 10 },
  { by: 'zeynep', at: ['okuma', 0, 1, 0], note: 'Yarım kalan kitaplar listem…', likes: ['selin', 'nehir', 'baris', 'aylin'], daysAgo: 22 },
  { by: 'nehir', at: ['okuma', 2, 2, 0], note: '', likes: ['zeynep', 'selin'], daysAgo: 5 },
  { by: 'baris', at: ['fener', 0, 2, 0], note: 'Her akşam yeniden uyarmak.', likes: ['deniz', 'zeynep', 'cem'], daysAgo: 31 },
  { by: 'cem', at: ['fener', 2, 2, 2], note: '', likes: ['deniz'], daysAgo: 18 },
  { by: 'nehir', at: ['masal', 2, 1, 1], note: 'Çocuklara okuyacağım.', likes: ['ela', 'zeynep'], daysAgo: 4, spoiler: false },
  { by: 'zeynep', at: ['piyano', 2, 1, 1], note: '', likes: ['deniz', 'baris', 'nehir'], daysAgo: 11 },
  { by: 'baris', at: ['piyano', 1, 1, 1], note: 'Ağladım.', likes: ['deniz', 'cem'], daysAgo: 8, spoiler: true },
  { by: 'selin', at: ['liman', 1, 0, 2], note: 'Ağların bütün sözleri…', likes: ['aylin', 'baris'], daysAgo: 28 },
];

// Reposts: [by, index of original quote in `quotes`, comment]
export const reposts = [
  ['cem', 6, 'Kesinlikle bu.'], ['zeynep', 8, 'Fener bekçisi için.'], ['selin', 3, 'Kerem’in cümlesi sağlam.'],
];

export const quoteComments = [
  { quote: 0, by: 'zeynep', text: 'Bu cümle bütün kitabı özetliyor bence.' },
  { quote: 0, by: 'cem', text: 'Kayıkhane sahnesini okurken ben de çocukluğuma gittim.' },
  { quote: 6, by: 'nehir', text: 'Benim kitaplığımda da üç tane var.' },
  { quote: 6, by: 'baris', text: 'Yer imi bir söz gibi, çok doğru.' },
  { quote: 8, by: 'deniz', text: 'Teşekkürler, bu satır yazarken en çok emek verdiğim yerdi.' },
];

// [bookKey, user, text, daysAgo, likes[], replies[{by,text}]]
export const comments = [
  { book: 'liman', by: 'baris', text: 'Bu kitabı bir oturuşta bitirdim. Mektuplar fikri müthiş; her bölüm bir kapı daha açıyor.', daysAgo: 40, likes: ['cem', 'nehir', 'zeynep'],
    replies: [{ by: 'aylin', text: 'Çok teşekkürler Barış, böyle okunmak güzel.', daysAgo: 39 }, { by: 'zeynep', text: 'Ben de aynı şekilde. Son bölümde ağladım.', daysAgo: 38 }] },
  { book: 'liman', by: 'nehir', text: 'Nöbette okudum, sabaha kadar düşündüm. Sisin tarifi çok iyi.', daysAgo: 33, likes: ['aylin', 'baris'], replies: [] },
  { book: 'liman', by: 'selin', text: 'Dilin sade ama çok katmanlı. İkinci bölümdeki ağ metaforu bende kaldı.', daysAgo: 27, likes: ['aylin'], replies: [{ by: 'aylin', text: 'Selin, senin yorumun benim için büyük şey.', daysAgo: 26 }] },
  { book: 'mektuplar', by: 'zeynep', text: 'Mektup formu çok zor bir tür; sen ise sanki hiç zorlanmamış gibi yazmışsın.', daysAgo: 22, likes: ['selin', 'nehir'], replies: [{ by: 'selin', text: 'Zorlandım, çok zorlandım ama bu yorum her şeye değdi.', daysAgo: 21 }] },
  { book: 'mektuplar', by: 'nehir', text: 'Soba paragrafı… Gözlerim doldu.', daysAgo: 15, likes: ['selin'], replies: [] },
  { book: 'kat', by: 'cem', text: 'Sonunu tahmin edemedim! Kapıcı karakteri müthiş yazılmış.', daysAgo: 30, likes: ['kerem', 'baris', 'onur'], replies: [{ by: 'kerem', text: 'Kapıcı benim de favorim.', daysAgo: 29 }] },
  { book: 'kat', by: 'baris', text: 'Apartman atmosferi çok gerçek. Üçüncü bölümde bir an nefesimi tuttum.', daysAgo: 24, likes: ['cem'], replies: [] },
  { book: 'kat', by: 'onur', text: 'Fikret Bey için devam kitabı gelirse hemen okurum.', daysAgo: 12, likes: ['kerem'], replies: [] },
  { book: 'mars', by: 'baris', text: 'Mesaj fikri çok iyi, yirmi dokuzuncu günden sonra ne olacak merak ediyorum.', daysAgo: 14, likes: ['mert', 'cem'], replies: [{ by: 'mert', text: 'Yeni bölüm bu hafta geliyor, söz!', daysAgo: 13 }] },
  { book: 'fener', by: 'zeynep', text: 'Bir günlük formunda bu kadar duygu veren az kitap okudum.', daysAgo: 36, likes: ['deniz', 'baris'], replies: [] },
  { book: 'fener', by: 'cem', text: 'Çocuğun sayma sahnesi çok sevimli.', daysAgo: 19, likes: ['deniz'], replies: [{ by: 'deniz', text: 'O sahneyi yazarken ben de gülümsedim.', daysAgo: 18 }] },
  { book: 'masal', by: 'nehir', text: 'Kızıma okudum, “kaşığın şarkısını” tekrar okuyalım dedi. Teşekkürler!', daysAgo: 10, likes: ['ela', 'zeynep'], replies: [{ by: 'ela', text: 'Bu yorum günümü kurtardı Nehir.', daysAgo: 9 }] },
  { book: 'okuma', by: 'zeynep', text: 'Yer imi bir söz gibi… Bu denemeyi çerçeveletip duvara asmak istiyorum.', daysAgo: 50, likes: ['selin', 'nehir', 'baris'], replies: [] },
  { book: 'okuma', by: 'baris', text: 'Kendi kitaplığıma baktım ve gerçekten hepsi yarım. Teşekkürler (ve hesabımı verdiğin için).', daysAgo: 44, likes: ['selin', 'zeynep'], replies: [{ by: 'selin', text: 'Hepimiz aynı gemideyiz Barış.', daysAgo: 43 }] },
  { book: 'piyano', by: 'nehir', text: 'Kapak sahnesinden sonra kitabı bırakamadım. Çok zarif bir anlatım.', daysAgo: 25, likes: ['deniz', 'zeynep'], replies: [] },
  { book: 'piyano', by: 'cem', text: 'Piyanonun gözünden yazmak cesur bir fikir. Çok yakıştı.', daysAgo: 17, likes: ['deniz', 'baris'], replies: [{ by: 'deniz', text: 'Cesaretlendiğim için teşekkürler.', daysAgo: 16 }] },
];

// Paragraph comments: [bookKey, chapterIndex, paragraphIndex, by, text, likes[]]
export const paragraphComments = [
  ['liman', 0, 0, 'baris', 'İlk cümleden sisin içine girdim.', ['aylin']],
  ['liman', 0, 2, 'nehir', 'Anahtar çay bardağının altında… Bu detay çok güzel.', ['aylin', 'cem']],
  ['liman', 1, 2, 'zeynep', 'Mektupların isim yazılı olması kalbime dokundu.', ['aylin', 'selin', 'baris']],
  ['kat', 0, 1, 'cem', 'İçeriden kilitli oda klasiği, ama burada çok taze.', ['kerem']],
  ['kat', 1, 2, 'baris', 'Kapıcının cümlesi bütün hikâyenin anahtarı mı?', ['kerem', 'cem']],
  ['mars', 1, 1, 'baris', 'Dört kelimelik mesaj, kırk sayfadan etkili.', ['mert']],
  ['fener', 0, 1, 'zeynep', 'Işık gelmeyecek olanlar için de yanar. Mükemmel.', ['deniz', 'baris', 'cem']],
  ['fener', 2, 2, 'nehir', 'Sayı sadece bir sayı değil. Evet.', ['deniz']],
  ['okuma', 0, 1, 'zeynep', 'Bu paragrafı defterime yazdım.', ['selin', 'baris']],
  ['piyano', 0, 1, 'cem', 'Elli yıl sonra kendi sesini duymak…', ['deniz']],
];

// Sessions (reading rooms): author, title, description, type, tags, cover, entries[{by, text}]
export const sessions = [
  { key: 's1', by: 'aylin', title: 'Sis ve Tuz: Liman Kasabası Edebiyatı', type: 'OPEN', cover: 's-deniz', daysAgo: 20,
    description: 'Liman kasabalarında geçen romanlar, öyküler ve şiirler üzerine yavaş bir sohbet.', tags: ['liman', 'roman', 'deniz'],
    entries: [
      { by: 'aylin', text: 'Hoş geldiniz. Bu odada bir liman romanında sisin ne işe yaradığını konuşalım istedim. Sis yalnızca hava durumu değil; hatırlamak ve unutmak arasında bir perde gibi.', likes: ['baris', 'nehir'] },
      { by: 'baris', text: 'Bana sisin hep “görememek” üzerine kurulduğu hissini veriyor. Görememek, hayal kurmanın ilk koşulu.', likes: ['aylin'] },
      { by: 'selin', text: 'Bence sis, anlatıcının güvenilmezliğini de taşıyor. Anlatan kişi her şeyi göremiyor, biz de ona güveniyoruz.', likes: ['aylin', 'zeynep'] },
      { by: 'nehir', text: 'Nöbette liman filmleri izliyorum, sis olunca çekim her zaman daha duygusal oluyor.', likes: [] },
      { by: 'zeynep', text: 'Bu odada okuma listesi önerebilir miyiz? Ben iki kitapla başlıyorum.', likes: ['aylin'] },
    ] },
  { key: 's2', by: 'kerem', title: 'Polisiye Kulübü: Kilitli Oda Problemi', type: 'OPEN', cover: 's-gri', daysAgo: 15,
    description: 'Kilitli oda cinayetleri neden hâlâ ilgi çekiyor? Klasik ve modern örnekler üzerine.', tags: ['polisiye', 'gizem', 'klasikler'],
    entries: [
      { by: 'kerem', text: 'Kilitli oda öykülerinin cazibesi, imkânsızı mümkün kılmasında. Ama asıl hikâye, her zaman kilidi kimin neden kapattığında.', likes: ['cem', 'onur'] },
      { by: 'cem', text: 'Ben çözümü hep ikinci planda buluyorum. Atmosfer ve şüpheliler daha çok sürüklüyor.', likes: ['kerem'] },
      { by: 'onur', text: 'Yeni bir kilitli oda yazacak olsanız, kapıyı kim kilitler? Dışarıdan mı içeriden mi?', likes: ['kerem', 'cem', 'baris'] },
      { by: 'baris', text: 'Bence içeriden. Çünkü içeride kilitlenmek isteyen biri her zaman daha ilginç.', likes: ['onur'] },
    ] },
  { key: 's3', by: 'selin', title: 'Mektup Yazma Atölyesi', type: 'FOLLOWERS_ONLY', cover: 's-cayir', daysAgo: 11,
    description: 'Takipçilerime özel: her hafta bir mektup yazıp odaya bırakıyoruz.', tags: ['mektup', 'atölye', 'yazma'],
    entries: [
      { by: 'selin', text: 'Bu haftanın konusu: hiç göndermediğiniz bir mektubun ilk üç cümlesi.', likes: ['zeynep', 'nehir'] },
      { by: 'zeynep', text: '“Sevgili Anneanne, geçen yaz kitaplığını toplarken bir şey buldum…” — gerisini yazamadım.', likes: ['selin'] },
      { by: 'nehir', text: '“Merhaba, nöbetim bitti ama düşüncelerim bitmedi.” İyi mi başlangıç?', likes: ['selin', 'zeynep'] },
    ] },
  { key: 's4', by: 'mert', title: 'Bilim Kurgu Saati: Yalnız Gemiler', type: 'OPEN', cover: 's-zeytin', daysAgo: 8,
    description: 'Uzay gemisi yalnızlığı üzerine hikâyeler: “Yolculuk” neden hep içsel bir yolculuk?', tags: ['bilimkurgu', 'uzay', 'yalnızlık'],
    entries: [
      { by: 'mert', text: 'Bir gemi ne kadar büyükse, içindeki yalnızlık o kadar küçülmüyor. Bu çelişki beni hep çeker.', likes: ['cem', 'baris'] },
      { by: 'cem', text: 'Bence yalnızlık, kalabalıkta başka bir şeye dönüşüyor: ses çıkarmama zorunluluğuna.', likes: ['mert'] },
    ] },
  { key: 's5', by: 'deniz', title: 'Tarih Sohbetleri: Günlükler Neden Önemli?', type: 'OPEN', cover: 's-balikci', daysAgo: 5,
    description: 'Sıradan insanların günlükleri, resmî tarihin bıraktığı boşlukları doldurur.', tags: ['tarih', 'günlük', 'hafıza'],
    entries: [
      { by: 'deniz', text: 'Bir fener bekçisinin ya da bir çiftçinin günlüğü, bir savaşın ayrıntısından çok sıradan bir sabahı korur.', likes: ['zeynep', 'baris', 'cem'] },
      { by: 'zeynep', text: 'Büyükannemin defterlerinde yalnızca yemek tarifleri var, ama aralarında hep bir cümle: “Bugün hava güzel.”', likes: ['deniz'] },
      { by: 'baris', text: 'Çocukken tuttuğum günlüğü bulursam okuyup okumayacağımı bilmiyorum.', likes: [] },
    ] },
  { key: 's6', by: 'aylin', title: 'Gece Okurları (Özel Oda)', type: 'PRIVATE', cover: 's-bugday', daysAgo: 3,
    description: 'Yalnızca davetliler: gece yarısından sonra okunan kitaplar. Erişim kodu ile girilir.', tags: ['gece', 'okuma'],
    entries: [
      { by: 'aylin', text: 'Bu odayı gece okuyanlar için açtım. Saat kaçta, hangi kitapla, ne içerek okuyorsunuz?', likes: ['nehir'] },
      { by: 'nehir', text: 'Gece vardiyasında, bir termos kahveyle ve çoğunlukla öykü kitaplarıyla.', likes: ['aylin'] },
    ] },
];

// Conversations between demo users: messages[{by, text, type?, quote?, book?}]
export const conversations = [
  { between: ['baris', 'aylin'], daysAgo: 6, unreadFor: 'aylin', messages: [
    { by: 'baris', text: 'Merhaba Aylin, Sisin Ardındaki Liman’ı bitirdim. Çok teşekkürler, uzun zamandır böyle bir kitap okumamıştım.' },
    { by: 'aylin', text: 'Merhaba Barış! Bunu duymak çok güzel. Hangi bölüm sende en çok iz bıraktı?' },
    { by: 'baris', text: 'İlk mektup. Kısacık ama içinde bir ömür var. Bir alıntı da paylaştım, görmüşsündür belki.' },
    { by: 'baris', text: '', type: 'QUOTE', quote: 0 },
    { by: 'aylin', text: 'Gördüm, çok sevindim. Yeni öykülerimi de yakında paylaşacağım, takipte kal!' },
    { by: 'baris', text: 'Kesinlikle. Bu arada Kış Mektupları’nı da önerebilirim, Selin’in yazdığı.' },
  ] },
  { between: ['zeynep', 'selin'], daysAgo: 4, unreadFor: 'zeynep', messages: [
    { by: 'zeynep', text: 'Selin Hanım, mektup atölyesine katılmak istiyorum. Takipçi olarak yeterli mi?' },
    { by: 'selin', text: 'Tabii Zeynep, zaten takipçilerime özel. Salı akşamı ilk görevi paylaşıyorum.' },
    { by: 'zeynep', text: 'Harika! Okuduğum bir kitabı da önerebilir miyim?' },
    { by: 'selin', text: 'Elbette, öner.' },
    { by: 'zeynep', text: '', type: 'BOOK', book: 'okuma' },
    { by: 'zeynep', text: 'Bu senin kitabın ama dünyanın en güzel denemelerinden biri olduğunu söylemeden geçemedim.' },
  ] },
  { between: ['cem', 'kerem'], daysAgo: 3, unreadFor: 'kerem', messages: [
    { by: 'cem', text: 'Kerem, Üçüncü Kat Cinayeti’nde kapıcıyı kasıtlı mı yazdın? Çok iyi bir karakter.' },
    { by: 'kerem', text: 'Kapıcı benim en sevdiğim karakterdi, bilinçli olarak sade bırakmıştım.' },
    { by: 'cem', text: 'Devam kitabı gelir mi?' },
    { by: 'kerem', text: 'Fikret Bey için bir taslağım var. Önümüzdeki aylarda paylaşırım.' },
  ] },
  { between: ['nehir', 'ela'], daysAgo: 2, unreadFor: null, messages: [
    { by: 'nehir', text: 'Ela, kızım masalı tekrar tekrar okutuyor! Yeni bölüm ne zaman?' },
    { by: 'ela', text: 'Bu hafta sonu! “Gökyüzüne mektup yazan saat” bölümünü bitirmek üzereyim.' },
    { by: 'nehir', text: 'Sabırsızlıkla bekliyoruz.' },
  ] },
];

// Notifications for the first-listed demo accounts
export const notifications = [
  { to: 'aylin', type: 'NEW_FOLLOWER', title: 'Yeni takipçi', message: 'Zeynep Korkmaz seni takip etmeye başladı.', icon: '👤', daysAgo: 1, read: false },
  { to: 'aylin', type: 'BOOK_LIKED', title: 'Kitabın beğenildi', message: 'Cem Aydın “Sisin Ardındaki Liman” kitabını beğendi.', icon: '❤️', daysAgo: 1, read: false },
  { to: 'aylin', type: 'COMMENT_RECEIVED', title: 'Yeni yorum', message: 'Nehir Özkan kitabına yorum yaptı: “Nöbette okudum, sabaha kadar düşündüm.”', icon: '💬', daysAgo: 2, read: false },
  { to: 'aylin', type: 'QUOTE_LIKED', title: 'Alıntı beğenildi', message: 'Alıntın 4 kişi tarafından beğenildi.', icon: '✂️', daysAgo: 3, read: true },
  { to: 'aylin', type: 'BADGE_EARNED', title: 'Rozet kazandın', message: 'Yazar rozetini kazandın!', icon: '✍️', daysAgo: 9, read: true },
  { to: 'aylin', type: 'POINTS_EARNED', title: 'Puan kazandın', message: 'Bu hafta 120 puan topladın.', icon: '⭐', daysAgo: 4, read: true },
  { to: 'baris', type: 'NEW_CHAPTER', title: 'Yeni bölüm', message: 'Mert Kaya “Kırk Gün Sonra Mars” için yeni bir bölüm ekledi.', icon: '📖', daysAgo: 1, read: false },
  { to: 'baris', type: 'SESSION_REPLY', title: 'Oturumda yanıt', message: 'Onur Çetin, “Kilitli Oda Problemi” oturumunda yanıt yazdı.', icon: '🪑', daysAgo: 2, read: false },
  { to: 'baris', type: 'QUOTE_LIKED', title: 'Alıntı beğenildi', message: 'Deniz Acar alıntını beğendi.', icon: '✂️', daysAgo: 3, read: true },
  { to: 'baris', type: 'BADGE_EARNED', title: 'Rozet kazandın', message: 'Kitap Kurdu rozetini kazandın!', icon: '📚', daysAgo: 6, read: true },
  { to: 'selin', type: 'NEW_FOLLOWER', title: 'Yeni takipçi', message: 'Ela Sezer seni takip etmeye başladı.', icon: '👤', daysAgo: 2, read: false },
  { to: 'selin', type: 'COMMENT_RECEIVED', title: 'Yeni yorum', message: 'Zeynep Korkmaz “Yarım Kalan Okuma” kitabına yorum yaptı.', icon: '💬', daysAgo: 5, read: true },
];

// Printed catalog (fictional titles; fake ISBNs; marked as demo records in the description)
export const printedBooks = [
  { title: 'Yağmurdan Önce Gelen Sessizlik', author: 'Nazlı Erdem', publisher: 'Karaağaç Yayınları', year: 2024, pages: 248, cover: 'p-utu', score: 940, edition: 3 },
  { title: 'Tuz ve Kâğıt', author: 'Burak Soylu', publisher: 'Mühür Kitap', year: 2023, pages: 312, cover: 'p-banyo', score: 905, edition: 2 },
  { title: 'Üç Mevsim Bir Ev', author: 'Hatice Gür', publisher: 'Çınar Yayınevi', year: 2022, pages: 184, cover: 'p-servante', score: 870, edition: 5 },
  { title: 'Köpeğin Bildiği', author: 'Tuncay Ersoy', publisher: 'Karaağaç Yayınları', year: 2025, pages: 144, cover: 'p-collie', score: 820, edition: 1 },
  { title: 'Şakayık Mevsimi', author: 'Ece Yurtseven', publisher: 'Mühür Kitap', year: 2021, pages: 276, cover: 'p-sakayik', score: 790, edition: 4 },
  { title: 'Adada Dört Kişi', author: 'Levent Başaran', publisher: 'Gölge Yayınları', year: 2024, pages: 336, cover: 'p-maria', score: 760, edition: 2 },
  { title: 'Güneyin Rengi', author: 'Sevgi Aksoy', publisher: 'Çınar Yayınevi', year: 2020, pages: 220, cover: 'p-tahiti', score: 720, edition: 6 },
  { title: 'Uyuyan Kütüphane', author: 'Mehmet Ali Kurt', publisher: 'Gölge Yayınları', year: 2023, pages: 198, cover: 'p-uyuyan', score: 680, edition: 1 },
  { title: 'İnancın Alegorisi', author: 'Rabia Özdemir', publisher: 'Karaağaç Yayınları', year: 2019, pages: 402, cover: 'p-alegori', score: 640, edition: 3 },
  { title: 'Anne Elinin Sıcaklığı', author: 'Aysel Tuna', publisher: 'Mühür Kitap', year: 2022, pages: 156, cover: 'p-anne', score: 610, edition: 2 },
  { title: 'Matador’un Son Pazarı', author: 'İlker Karahan', publisher: 'Çınar Yayınevi', year: 2021, pages: 288, cover: 'p-matador', score: 570, edition: 1 },
  { title: 'Lavtanın Sesi', author: 'Gülşen Bayram', publisher: 'Gölge Yayınları', year: 2025, pages: 128, cover: 'p-lavta', score: 530, edition: 1 },
];

// Printed reading library: [user, printed book index, rating, review, daysAgo]
export const printedReadings = [
  ['baris', 0, 5, 'Sessizliği bu kadar güzel anlatan çok az kitap var.', 12],
  ['baris', 1, 4, 'Bazı bölümleri yavaştı ama sonu çok iyiydi.', 30],
  ['zeynep', 0, 5, 'Üç kez okudum, her seferinde başka bir şey gördüm.', 20],
  ['nehir', 2, 4, 'Nöbet arasında okuyup bitirdim.', 8],
  ['cem', 3, 3, 'Kısa ve ilginç ama biraz aceleye gelmiş.', 15],
  ['zeynep', 4, 5, '', 25],
  ['selin', 1, 5, 'Mühür Kitap’ın en iyi işi olabilir.', 40],
];
