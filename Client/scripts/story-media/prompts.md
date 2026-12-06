# Görsel ve video promptları

Araç: Google AI Pro (anahtar kareler Gemini görsel modeli, klipler Flow → Veo "Frames to Video").
Yedek: Kling (başlangıç ve bitiş karesi). Ses kapalı. Güncel fiyat ve kullanım şartlarını abonelikten önce kontrol et.

## Kurallar
- Kamera hiç hareket etmez: hafif yukarıdan 3/4 bakış, 35mm.
- İnsan, el, yüz yok. Okunabilir yazı, rakam, logo, mühür yok (bunları site çiziyor).
- Zemin her karede aynı düz sıcak açık gri.
- Her şey karenin ortadaki 4:3 alanında ve kenarlardan boşluklu dursun (yanlar kırpılacak).
- Sırayla üret: onaylanan her anahtar kare, sonrakine referans görsel olarak eklenir.
- Klip N'in bitiş karesi, klip N+1'in başlangıç karesinin aynı dosyası olmalı.

## STİL BLOĞU (her görsel promptunun sonuna ekle)

    Photorealistic studio product photograph. Locked camera, slightly elevated three-quarter view, 35mm lens,
    16:9 frame with the whole subject inside the central 4:3 area and generous margin. Seamless flat warm light
    gray backdrop and floor (#D9D6D0), perfectly uniform, no horizon line, no gradient, no vignette. Soft warm
    key light from the upper left, gentle realistic contact shadows. Sharp focus everywhere. No people, no hands,
    no readable text, no numbers, no logos, no watermark.

## R — Kitap referansı (önce bunu üret ve onayla)

    A single hardcover book, 13.5 x 21 cm, bound in deep ink-brown linen cloth (#1F1B16) with visible weave,
    slightly rounded spine, cream paper page block, a thin vermilion-orange (#FF4A1C) ribbon bookmark and one
    small blind-debossed orange rule on the cover. No title, no lettering. [STİL BLOĞU]

## P — Boş zemin karesi (plaka)

    Only the empty seamless backdrop and floor, nothing on it. Same light and framing. [STİL BLOĞU]

## Anahtar kareler

K0 — daktilo, boş kâğıt:

    A vintage 1950s mechanical typewriter in matte dark enamel with round keys, a single blank cream sheet
    rolled into the platen, carriage at the right end of its travel. [STİL BLOĞU]

K1 — dolu sayfa (referans: K0):

    The exact same typewriter and framing. The sheet is now rolled up higher and filled with neat lines of
    typewritten text, too small and soft to be read. Carriage near the left end. [STİL BLOĞU]

K2 — sayfa yığını (referans: K1, R):

    Typewriter gone. In the centre, a tall slightly uneven stack of about two hundred typed cream manuscript
    pages lying flat, a few top sheets askew. [STİL BLOĞU]

K3 — ciltli kitap (referans: K2, R):

    The same spot: the exact book from the reference lying flat, closed, the same footprint and similar height
    as the manuscript stack, ribbon bookmark visible. [STİL BLOĞU]

K4 — destek (referans: K3):

    The same book lying in the same place, surrounded by a soft warm glow; a few small folded vermilion paper
    hearts and tiny golden motes of light hover close above it. [STİL BLOĞU]

K5 — rafta (referans: R):

    A short freestanding section of a warm walnut bookshelf, fully visible with backdrop around it, holding a
    row of plain cloth-bound books in muted cream, gray and brown with blank spines. The reference book stands
    upright among them in the centre, its orange ribbon hanging down. [STİL BLOĞU]

## Klipler (her birine ekle)

    Locked-off camera, no zoom, no pan, no cuts. The backdrop stays completely unchanged and flat. Photorealistic,
    natural physics, smooth continuous motion. No people, no hands, no text overlays, no sound.

C1 (K0 → K1):

    The typewriter types by itself: keys dip one after another, typebars strike, lines appear on the sheet, the
    carriage steps left and snaps back at the end of each line while the paper advances.

C2 (K1 → K2):

    The finished page rolls out of the typewriter and floats down flat in the centre; more typed pages follow,
    faster and faster, building a tall stack, while the typewriter glides smoothly out of frame to the left.

C3 (K2 → K3):

    The loose stack taps itself into perfect alignment, a linen cover slides under it and folds over the top, the
    spine rounds into shape, forming one finished hardcover book. A single continuous transformation.

C4 (K3 → K4):

    A warm glow rises around the closed book while small folded vermilion paper hearts and motes of light drift
    in from all sides and gently gather above it. The book itself stays still.

C5 (K4 → K5):

    The hearts fade into the book, the book lifts gently and turns upright as a walnut bookshelf section glides
    into place; the book slides into the empty gap between the other books and settles.

## Çekim seçerken
Her klipten birkaç deneme al. Ele: kitabın renk veya boyut değiştirmesi, zeminde dalgalanma, beliren el veya
yazı, daktilo tuşlarının erimesi, kadrajdan taşan obje.
