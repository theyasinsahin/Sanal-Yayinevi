"""Betiklerin ortak yolları ve storyFrames.json hesapları."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MEDIA = ROOT / "media" / "story"
MANIFEST = ROOT / "Client/src/components/Landing/HowItWorksStory/storyFrames.json"
PREVIEW = ROOT / "Client/public/story-media-preview"


def manifest():
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def js_round(value):
    return int(value + 0.5)


def clip_ranges(data=None, count=None):
    """Her klibin masaüstü dizisindeki (ilk, son) kare indeksi; son kare snap noktasına denk gelir."""
    data = data or manifest()
    count = count or data["sets"]["desktop"]["count"]
    total = sum(clip["weight"] for clip in data["clips"])
    ranges, start, passed = [], 0, 0
    for clip in data["clips"]:
        passed += clip["weight"]
        end = js_round(passed / total * (count - 1))
        ranges.append((clip, start, end))
        start = end + 1
    return ranges


def still_indices(data=None):
    """Dört adımın bitiş karesi."""
    ends = {}
    for clip, _, end in clip_ranges(data):
        ends[clip["step"]] = end
    return [ends[step] for step in sorted(ends)]


def clip_of(index, data=None):
    for clip, start, end in clip_ranges(data):
        if start <= index <= end:
            return clip["id"]
    raise ValueError(f"Kare aralık dışında: {index}")
