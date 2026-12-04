"""Extract the complete landscape tea sequence for desktop scroll scrubbing."""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "flow" / "desktop"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    source = args.input.resolve()
    if not source.is_file():
        parser.error(f"Video not found: {source}")

    frames = OUT / "frames"
    staging = OUT / "frames-next"
    for target in (frames, staging):
        if not target.resolve().is_relative_to(ROOT.resolve()):
            raise RuntimeError(f"Unsafe output path: {target}")
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)

    subprocess.run([
        args.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
        "-an", "-vf", "scale=1280:720:flags=lanczos", "-vsync", "0",
        "-start_number", "0", "-c:v", "libwebp", "-quality", "73",
        "-compression_level", "4", str(staging / "frame_%04d.webp"),
    ], check=True)
    extracted = sorted(staging.glob("frame_*.webp"))
    if len(extracted) != 358 or any(path.name != f"frame_{i:04d}.webp" for i, path in enumerate(extracted)):
        raise RuntimeError(f"Expected all 358 ordered frames, got {len(extracted)}")

    if frames.exists():
        shutil.rmtree(frames)
    staging.rename(frames)
    manifest = {
        "fps": 24, "frameCount": 358, "width": 1280, "height": 720,
        "sourceDurationSeconds": 14.93,
        "beats": {"pourEnd": 3.65, "dunkEnd": 7.0,
                  "rollersEnd": 10.75, "jarEnd": 14.93},
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Exported {len(extracted)} desktop frames to {frames}")


if __name__ == "__main__":
    main()
