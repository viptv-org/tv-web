"""Build inset focus overlays for the shared TV artwork dimensions."""
from pathlib import Path

from PIL import Image, ImageDraw

output = Path(__file__).resolve().parents[1] / "roku/pkg/assets/focus"
output.mkdir(exist_ok=True)
scale = 4
for w, h, radius in [(212, 318, 12), (232, 348, 12), (256, 383, 12),
                     (424, 238, 12), (414, 233, 12), (356, 200, 10)]:
    ring = Image.new("RGBA", (w * scale, h * scale))
    draw = ImageDraw.Draw(ring)
    for inset, color in [(0, (255, 255, 255, 255)), (3, (0, 0, 0, 89)), (5, (0, 0, 0, 0))]:
        d = inset * scale
        draw.rounded_rectangle((d, d, ring.width - d - 1, ring.height - d - 1),
                               radius=(radius - inset) * scale, fill=color)
    ring.resize((w, h), Image.Resampling.LANCZOS).save(output / f"{w}x{h}.png", optimize=True)
