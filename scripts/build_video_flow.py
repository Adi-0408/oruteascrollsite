"""Motion-interpolate the full portrait tea video for smooth scroll scrubbing.

The video is copied in full. No crop or time trim is applied.
Requires FFmpeg and Pillow (for the small glass carry-over cutout).
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "flow"
FPS = 36
SIZE = (540, 960)
NATIVE_FRAME_COUNT = 358
TARGET_FRAME_COUNT = 538


def run(*args: str) -> None:
    subprocess.run(args, check=True)


def glass_cutout(ffmpeg: str, source: Path) -> None:
    still = OUT / "glass-still.png"
    run(ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-ss", "3.5",
        "-i", str(source), "-frames:v", "1", str(still))
    image = Image.open(still).convert("RGBA")
    mask = Image.new("L", image.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.polygon([(153, 857), (220, 825), (850, 825), (925, 860),
                  (924, 987), (1010, 1010), (1079, 1060), (1079, 1460),
                  (988, 1535), (875, 1590), (841, 1708), (789, 1779),
                  (374, 1809), (282, 1768), (224, 1674), (155, 917)], fill=255)
    draw.ellipse((860, 1105, 1043, 1472), fill=0)
    mask = mask.filter(ImageFilter.GaussianBlur(7))
    image.putalpha(mask)
    image.crop((120, 790, 1080, 1840)).save(OUT / "glass-cutout.webp", quality=86)
    still.unlink()


def complete_tail(ffmpeg: str, source: Path, frames: Path, count: int) -> int:
    """Minterpolate needs lookahead, so blend its short tail into the exact last frame."""
    if count >= TARGET_FRAME_COUNT:
        return count
    last_still = OUT / "last-source-frame.png"
    run(ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
        "-vf", f"select=eq(n\\,{NATIVE_FRAME_COUNT - 1}),scale={SIZE[0]}:{SIZE[1]}",
        "-frames:v", "1", str(last_still))
    final = Image.open(last_still).convert("RGB")
    previous = Image.open(frames / f"frame_{count - 1:04d}.webp").convert("RGB")
    missing = TARGET_FRAME_COUNT - count
    for step in range(1, missing + 1):
        image = Image.blend(previous, final, step / missing)
        image.save(frames / f"frame_{count + step - 1:04d}.webp", quality=76)
    last_still.unlink()
    return TARGET_FRAME_COUNT


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    source = args.input.resolve()
    if not source.is_file():
        parser.error(f"Video not found: {source}")
    frames = OUT / "frames"
    next_frames = OUT / "frames-next"
    # Both targets are fixed children of this project. Check before replacing frames.
    root = ROOT.resolve()
    if not frames.resolve().is_relative_to(root) or not next_frames.resolve().is_relative_to(root):
        raise RuntimeError("Frame paths must stay inside the project")
    if next_frames.exists():
        shutil.rmtree(next_frames)
    next_frames.mkdir(parents=True)
    shutil.copyfile(source, OUT / "oru-flow.mp4")
    run(args.ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
        "-an", "-vf", f"scale={SIZE[0]}:{SIZE[1]}:flags=lanczos,"
        f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=obmc:me_mode=bidir:"
        "scd=fdiff:scd_threshold=8",
        "-start_number", "0", "-c:v", "libwebp", "-quality", "76",
        "-compression_level", "4", str(next_frames / "frame_%04d.webp"))
    count = len(list(next_frames.glob("frame_*.webp")))
    if count < 500:
        raise RuntimeError(f"Expected the complete 14.93-second video; got only {count} frames")
    count = complete_tail(args.ffmpeg, source, next_frames, count)
    if frames.exists():
        shutil.rmtree(frames)
    next_frames.rename(frames)
    glass_cutout(args.ffmpeg, source)
    manifest = {"fps": FPS, "frameCount": count, "width": SIZE[0],
                "height": SIZE[1], "scrollStartFrame": 0,
                "sourceDurationSeconds": 14.93,
                "beats": {"pourEnd": 4.45, "dunkEnd": 8.55,
                          "rollersEnd": 12.9, "jarEnd": 14.93}}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Exported all {count} frames to {frames}")


if __name__ == "__main__":
    main()
