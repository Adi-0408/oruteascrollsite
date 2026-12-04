"""Create a quick contact sheet to inspect marks in both source sequences."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = (0, 70, 140, 210, 280, 357)
SHEET = Image.new("RGB", (6 * 240, 2 * 280), "#222")
draw = ImageDraw.Draw(SHEET)
for row, name in enumerate(("desktop", "mobile")):
    folder = ROOT / "public" / "flow" / ("desktop/frames" if name == "desktop" else "frames")
    for column, sample in enumerate(SAMPLES):
        index = sample if name == "desktop" else round(sample * 537 / 357)
        with Image.open(folder / f"frame_{index:04d}.webp") as image:
            preview = image.convert("RGB")
            preview.thumbnail((240, 250))
        x, y = column * 240, row * 280 + 20
        SHEET.paste(preview, (x + (240 - preview.width) // 2, y))
        draw.text((x + 5, row * 280 + 4), f"{name} {index}", fill="white")
SHEET.save(ROOT / "frames" / "logo_review.jpg", quality=90)
