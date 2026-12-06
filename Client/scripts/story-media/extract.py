#!/usr/bin/env python3
"""media/story/raw/c1..c5 videolarından, manifest ağırlıklarına göre PNG kareleri çıkarır."""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from common import MEDIA, clip_ranges, js_round, manifest


def find_clip(clip_id):
    matches = sorted(p for p in (MEDIA / "raw").glob(f"{clip_id}.*") if p.suffix.lower() in {".mp4", ".mov", ".webm"})
    if not matches:
        sys.exit(f"Eksik klip: {MEDIA / 'raw' / clip_id}.mp4")
    return matches[0]


def main():
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg bulunamadı: sudo apt install ffmpeg")
    data = manifest()
    size = data["sets"]["desktop"]
    width, height = size["width"], size["height"]
    out = MEDIA / "frames"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for number, (clip, start, end) in enumerate(clip_ranges(data)):
        with tempfile.TemporaryDirectory() as temp:
            subprocess.run([
                "ffmpeg", "-loglevel", "error", "-i", str(find_clip(clip["id"])),
                "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height}",
                f"{temp}/%05d.png",
            ], check=True)
            source = sorted(Path(temp).glob("*.png"))
            wanted = end - start + 1
            for offset in range(wanted):
                # İlk klip kendi ilk karesiyle başlar; sonrakiler önceki klibin son karesini tekrar etmez.
                position = offset / (wanted - 1) if number == 0 else (offset + 1) / wanted
                frame = source[js_round(position * (len(source) - 1))]
                shutil.copy(frame, out / f"f_{start + offset + 1:04d}.png")
        print(f"{clip['id']}: {wanted} kare ({len(source)} kaynak kareden)")


if __name__ == "__main__":
    main()
