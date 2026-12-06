# "Nasıl çalışır" animasyonu: üretim rehberi

AI ile üretilen 5 klip → PNG kareler → arka plan silme → şeffaf WebP → Cloudinary.
Sayılar ve zamanlama tek yerde: `src/components/Landing/HowItWorksStory/storyFrames.json`.
Ham ve ara dosyalar repo kökünde `media/story/` altındadır ve git'e girmez.

Kareler yayımlanana kadar (`"published": false`) bölümde SVG sahne (`StoryScene`, durumları `sceneStates.js`)
görünür. Kareler yayımlanıp yüklenince sahnenin üstünde oynar; adım sınırları (`STEP_POINTS`) ikisinde de aynıdır.

## Kurulum (bir kez)

    sudo apt install ffmpeg python3-venv libatomic1
    cd Client/scripts/story-media
    python3 -m venv ~/.venvs/betik-media
    source ~/.venvs/betik-media/bin/activate
    pip install -r requirements.txt

## Videolar gelmeden deneme

    python3 placeholders.py && python3 encode.py --preview
    cd ../.. && REACT_APP_STORY_FRAMES_URL=/story-media-preview npm start

## Gerçek üretim

1. `prompts.md` ile anahtar kareleri ve klipleri üret.
2. Klipleri `media/story/raw/c1.mp4` … `c5.mp4` olarak koy.
3. Boş zemin karesini `media/story/plates/plate.png` olarak koy (klibe özel: `c1.png` …).
4. `python3 extract.py`
5. `python3 matte.py` (ilk çalıştırmada model iner; gölge zayıfsa `--shadow-gain 2`)
6. `python3 encode.py --preview`, sonra yukarıdaki `npm start` komutuyla kontrol et.
7. Yükle: `CLOUDINARY_URL=cloudinary://KEY:SECRET@CLOUD node upload.mjs`
   Anahtarı hiçbir dosyaya yazma, commit etme.
8. `storyFrames.json` içinde `"published": true` yap; mühür ve sayaç konumlarını (`overlays`, yüzde)
   gerçek karelere göre ayarla.

Aynı sürüm altında kareler değiştirilmez: yeni çekimde `version` değerini artır (`v2`).
