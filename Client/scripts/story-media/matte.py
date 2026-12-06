#!/usr/bin/env python3
"""Karelerin arka planını siler (BiRefNet) ve temas gölgelerini yarı saydam siyah olarak korur.

Boş zemin kareleri: media/story/plates/c1.png … veya hepsi için plates/plate.png.
Plaka yoksa zemin rengi karenin köşelerinden tahmin edilir.
"""
import argparse
import sys

import numpy as np
from PIL import Image

from common import MEDIA, clip_of

# trust_remote_code Hugging Face'teki model kodunu çalıştırır; resmi BiRefNet deposu kullanılır.
MODEL = "ZhengPeng7/BiRefNet"


def load_model():
    import torch
    from torchvision import transforms
    from transformers import AutoModelForImageSegmentation

    device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cpu":
        print("Uyarı: CUDA yok, işlem çok yavaş olacak.", file=sys.stderr)
    model = AutoModelForImageSegmentation.from_pretrained(MODEL, trust_remote_code=True).to(device).float().eval()
    prepare = transforms.Compose([
        transforms.Resize((1024, 1024)), transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    def predict(image):
        with torch.no_grad():
            mask = model(prepare(image).unsqueeze(0).to(device))[-1].sigmoid()[0, 0].cpu().numpy()
        resized = Image.fromarray((mask * 255).astype(np.uint8)).resize(image.size, Image.BILINEAR)
        return np.asarray(resized, np.float32) / 255

    return predict


def plate_for(index, frame):
    for name in (f"{clip_of(index)}.png", "plate.png"):
        path = MEDIA / "plates" / name
        if path.exists():
            image = Image.open(path).convert("RGB").resize((frame.shape[1], frame.shape[0]), Image.LANCZOS)
            return np.asarray(image, np.float32) / 255
    corners = np.concatenate([frame[:40, :40], frame[:40, -40:], frame[-40:, :40], frame[-40:, -40:]]).reshape(-1, 3)
    return np.ones_like(frame) * np.median(corners, axis=0)


def compose(frame, plate, mask, shadow_gain):
    luma = np.array([0.299, 0.587, 0.114], np.float32)
    # Küçük, kopuk ve renkli parçacıklar (kâğıt kalpler) modelden kaçarsa renk farkıyla yakalanır.
    chroma = lambda rgb: rgb - (rgb @ luma)[..., None]
    particles = np.clip((np.linalg.norm(chroma(frame) - chroma(plate), axis=-1) - 0.12) / 0.14, 0, 1)
    alpha = np.maximum(mask, particles)
    alpha[alpha < 0.02] = 0
    # Zemin rengini kenarlardan çıkar (despill).
    safe = np.maximum(alpha, 0.05)[..., None]
    foreground = np.clip((frame - (1 - safe) * plate) / safe, 0, 1)
    foreground = np.where(alpha[..., None] > 0.95, frame, foreground)
    darkening = 1 - (frame @ luma) / np.maximum(plate @ luma, 1e-3)
    shadow = np.clip((darkening - 0.035) * shadow_gain, 0, 0.6) * (1 - alpha)
    total = alpha + shadow
    color = foreground * (alpha / np.maximum(total, 1e-6))[..., None]
    return np.dstack([color, np.clip(total, 0, 1)])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shadow-gain", type=float, default=1.4, help="Gölge yoğunluğu")
    args = parser.parse_args()
    frames = sorted((MEDIA / "frames").glob("f_*.png"))
    if not frames:
        sys.exit("Önce extract.py çalıştırılmalı.")
    out = MEDIA / "cutout"
    out.mkdir(parents=True, exist_ok=True)
    predict = load_model()
    for number, path in enumerate(frames):
        image = Image.open(path).convert("RGB")
        frame = np.asarray(image, np.float32) / 255
        index = int(path.stem.split("_")[1]) - 1
        result = compose(frame, plate_for(index, frame), predict(image), args.shadow_gain)
        Image.fromarray((result * 255 + 0.5).astype(np.uint8), "RGBA").save(out / path.name)
        print(f"\r{number + 1}/{len(frames)}", end="", flush=True)
    print()


if __name__ == "__main__":
    main()
