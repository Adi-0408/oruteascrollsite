"""Prepare compact, watermark-free desktop and mobile scroll sequences.

Both videos are sampled across their complete 14.93-second runtime at 20 fps.
At the site's five-second traversal this yields at most 60 new frames per second.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
FLOW = ROOT / "public" / "flow"
FPS = 20
COUNT = 299
BEATS = {
    "desktop": {"pourEnd": 3.65, "dunkEnd": 7.0, "rollersEnd": 10.75, "jarEnd": 14.93},
    "mobile": {"pourEnd": 4.45, "dunkEnd": 8.55, "rollersEnd": 12.9, "jarEnd": 14.93},
}
SPECS = {
    "desktop": ((1280, 720), (1130, 560, 64, 70), 73),
    "mobile": ((540, 960), (429, 848, 43, 45), 76),
}


def prepare(name: str, source: Path, ffmpeg: str) -> None:
    size, mark, quality = SPECS[name]
    folder = FLOW / "desktop" if name == "desktop" else FLOW
    frames = folder / "frames"
    staging = folder / "frames-next"
    for target in (frames, staging):
        if not target.resolve().is_relative_to(ROOT.resolve()):
            raise RuntimeError(f"Unsafe output path: {target}")
    if not source.is_file():
        raise FileNotFoundError(source)
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)

    x, y, w, h = mark
    filters = (f"fps={FPS},scale={size[0]}:{size[1]}:flags=lanczos,"
               f"delogo=x={x}:y={y}:w={w}:h={h}:show=0")
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
        "-an", "-vf", filters, "-start_number", "0", "-c:v", "libwebp",
        "-quality", str(quality), "-compression_level", "4",
        str(staging / "frame_%04d.webp"),
    ], check=True)
    extracted = sorted(staging.glob("frame_*.webp"))
    if len(extracted) == COUNT - 1:
        # The fps filter can end 25 ms before this video's final source frame.
        # Append that exact final image so the scroll always reaches the jar end.
        final_filters = (f"select=eq(n\\,357),scale={size[0]}:{size[1]}:flags=lanczos,"
                         f"delogo=x={x}:y={y}:w={w}:h={h}:show=0")
        subprocess.run([
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
            "-an", "-vf", final_filters, "-frames:v", "1", "-c:v", "libwebp",
            "-quality", str(quality), "-compression_level", "4",
            str(staging / f"frame_{COUNT - 1:04d}.webp"),
        ], check=True)
        extracted = sorted(staging.glob("frame_*.webp"))
    if len(extracted) != COUNT or any(path.name != f"frame_{i:04d}.webp" for i, path in enumerate(extracted)):
        raise RuntimeError(f"Expected {COUNT} complete {name} frames, got {len(extracted)}")
    with Image.open(extracted[0]) as first, Image.open(extracted[-1]) as last:
        if first.size != size or last.size != size:
            raise RuntimeError(f"Incorrect {name} frame dimensions")

    frames.mkdir(exist_ok=True)
    for image in extracted:
        shutil.copy2(image, frames / image.name)
    for old in frames.glob("frame_*.webp"):
        if int(old.stem.split("_")[-1]) >= COUNT:
            old.unlink()
    shutil.rmtree(staging)

    if name == "mobile":
        for scene, index in {"pour": 46, "dunk": 122, "rollers": 203, "jar": 283}.items():
            with Image.open(frames / f"frame_{index:04d}.webp") as source_frame:
                backdrop = source_frame.convert("RGB").resize((270, 480), Image.Resampling.LANCZOS)
            backdrop = ImageEnhance.Brightness(backdrop.filter(ImageFilter.GaussianBlur(22))).enhance(0.42)
            backdrop.save(FLOW / f"backdrop-{scene}.webp", "WEBP", quality=70, method=4)

    manifest = {
        "fps": FPS, "frameCount": COUNT, "width": size[0], "height": size[1],
        "sourceDurationSeconds": 14.93, "beats": BEATS[name],
    }
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Prepared {COUNT} {name} frames")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--desktop-input", required=True, type=Path)
    parser.add_argument("--mobile-input", default=FLOW / "oru-flow.mp4", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    prepare("desktop", args.desktop_input.resolve(), args.ffmpeg)
    prepare("mobile", args.mobile_input.resolve(), args.ffmpeg)


if __name__ == "__main__":
    main()
