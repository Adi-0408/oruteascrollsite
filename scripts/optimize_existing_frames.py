"""Resize the complete scroll sequence and make lightweight scene backdrops."""
from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter


root = Path(__file__).resolve().parents[1]
flow = root / "public" / "flow"
frames = flow / "frames"
manifest_path = flow / "manifest.json"
if not frames.resolve().is_relative_to(root.resolve()):
    raise RuntimeError("Frames must stay inside the project")
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
if manifest["frameCount"] != 538:
    raise RuntimeError("Expected the complete 538-frame sequence")

for index in range(manifest["frameCount"]):
    path = frames / f"frame_{index:04d}.webp"
    if not path.is_file():
        raise RuntimeError(f"Missing frame {index}")
    with Image.open(path) as source:
        if source.size == (540, 960):
            continue
        image = source.convert("RGB").resize((540, 960), Image.Resampling.LANCZOS)
    temp = frames / f"frame_{index:04d}.tmp.webp"
    image.save(temp, "WEBP", quality=76, method=4)
    try:
        os.replace(temp, path)
    except PermissionError:
        shutil.copyfile(temp, path)
        temp.unlink()

for name, index in {"pour": 82, "dunk": 220, "rollers": 365, "jar": 510}.items():
    with Image.open(frames / f"frame_{index:04d}.webp") as source:
        image = source.convert("RGB").resize((270, 480), Image.Resampling.LANCZOS)
    image = image.filter(ImageFilter.GaussianBlur(22))
    image = ImageEnhance.Brightness(image).enhance(0.42)
    image.save(flow / f"backdrop-{name}.webp", "WEBP", quality=70, method=4)

manifest["width"] = 540
manifest["height"] = 960
manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
print("Optimized 538 frames to 540x960 and created four static backdrops")
