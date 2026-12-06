#!/usr/bin/env python3
"""Gerçek videolar gelmeden bölümü denemek için numaralı, şeffaf yer tutucu kareler üretir."""
import shutil

from PIL import Image, ImageDraw

from common import MEDIA, clip_of, manifest


def main():
    data = manifest()
    spec = data["sets"]["desktop"]
    width, height, count = spec["width"], spec["height"], spec["count"]
    out = MEDIA / "cutout"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for index in range(count):
        image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        progress = index / (count - 1)
        left = 150 + progress * 500
        draw.ellipse((left - 20, 640, left + 420, 700), fill=(0, 0, 0, 50))
        draw.rounded_rectangle((left, 260, left + 400, 660), 14, fill=(58, 52, 44, 255))
        draw.text((left + 30, 300), f"{clip_of(index, data)}  {index + 1}/{count}", fill=(247, 243, 234, 255), font_size=40)
        image.save(out / f"f_{index + 1:04d}.png")
    print(f"{count} yer tutucu kare: {out}\nSırada: python3 encode.py --preview")


if __name__ == "__main__":
    main()
