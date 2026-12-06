#!/usr/bin/env python3
"""Arka planı silinmiş PNG'lerden masaüstü, mobil ve statik WebP setlerini üretir."""
import argparse
import io
import shutil
import sys

from PIL import Image

from common import MEDIA, PREVIEW, js_round, manifest, still_indices

BUDGET_MB = {"desktop": 6.0, "mobile": 2.5}


def encode(path, size, quality):
    image = Image.open(path).convert("RGBA").resize(size, Image.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=quality, alpha_quality=85, method=6)
    return buffer.getvalue()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="Yerel deneme için Client/public altına da kopyala")
    args = parser.parse_args()
    data = manifest()
    frames = sorted((MEDIA / "cutout").glob("f_*.png"))
    expected = data["sets"]["desktop"]["count"]
    if len(frames) != expected:
        sys.exit(f"cutout/ altında {expected} kare bekleniyor, {len(frames)} bulundu.")
    out = MEDIA / "web"
    shutil.rmtree(out, ignore_errors=True)
    for name, spec in data["sets"].items():
        size = (spec["width"], spec["height"])
        picks = [frames[js_round(i / (spec["count"] - 1) * (expected - 1))] for i in range(spec["count"])]
        for quality in range(80, 39, -8):
            encoded = [encode(path, size, quality) for path in picks]
            megabytes = sum(map(len, encoded)) / 1024 / 1024
            if megabytes <= BUDGET_MB[name]:
                break
        folder = out / name
        folder.mkdir(parents=True)
        for number, blob in enumerate(encoded):
            (folder / f"f_{number + 1:04d}.webp").write_bytes(blob)
        warning = "" if megabytes <= BUDGET_MB[name] else "  ⚠ bütçe aşıldı"
        print(f"{name}: {len(encoded)} kare, {megabytes:.2f} MB, kalite {quality}{warning}")
    stills = out / "stills"
    stills.mkdir()
    desktop = (data["sets"]["desktop"]["width"], data["sets"]["desktop"]["height"])
    for number, index in enumerate(still_indices(data)):
        (stills / f"s_{number + 1:02d}.webp").write_bytes(encode(frames[index], desktop, 82))
    print("stills: 4 kare")
    if args.preview:
        shutil.rmtree(PREVIEW, ignore_errors=True)
        shutil.copytree(out, PREVIEW)
        print(f"Önizleme: {PREVIEW}")


if __name__ == "__main__":
    main()
