"""Halve the existing 72 fps frame set while preserving its final video frame."""
from __future__ import annotations

import json
import shutil
from pathlib import Path


root = Path(__file__).resolve().parents[1]
flow = root / "public" / "flow"
frames = flow / "frames"
reduced = flow / "frames-reduced"
for path in (frames, reduced):
    if not path.resolve().is_relative_to(root.resolve()):
        raise RuntimeError(f"Unsafe frame path: {path}")

manifest_path = flow / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
if manifest["fps"] != 72 or manifest["frameCount"] != 1074:
    raise RuntimeError("Expected the original 72 fps, 1,074-frame sequence")
if not reduced.exists():
    reduced.mkdir()
    for index in range(537):
        source = frames / f"frame_{index * 2:04d}.webp"
        if not source.is_file():
            raise RuntimeError(f"Missing source frame: {source}")
        shutil.copy2(source, reduced / f"frame_{index:04d}.webp")
    # The 72 fps set's last frame is the exact end of the supplied video.
    shutil.copy2(frames / "frame_1073.webp", reduced / "frame_0537.webp")
if len(list(reduced.glob("frame_*.webp"))) != 538:
    raise RuntimeError("Reduced sequence is incomplete")

# Windows may keep the served directory open. Replace individual files instead
# of renaming that directory; the staging set allows a safe retry on failure.
for index in range(538):
    shutil.copy2(reduced / f"frame_{index:04d}.webp", frames / f"frame_{index:04d}.webp")
for index in range(538, 1074):
    (frames / f"frame_{index:04d}.webp").unlink(missing_ok=True)
manifest["fps"] = 36
manifest["frameCount"] = 538
manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
shutil.rmtree(reduced)

print("Reduced full video sequence to 538 frames at 36 fps")
