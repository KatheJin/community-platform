"""Create a lightweight review preview from synthetic acceptance screenshots."""
import base64
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageOps

paths = sorted(Path("frontend/test-results").rglob("*.png"))
if not paths:
    raise SystemExit("No browser screenshots available")
canvas = Image.new("RGB",(720, 275*((len(paths)+2)//3)), "white")
for n,path in enumerate(paths):
    with Image.open(path) as source:
        preview = ImageOps.contain(source.convert("RGB"),(234,265))
    x,y=(n%3)*240,(n//3)*275
    canvas.paste(preview,(x+(240-preview.width)//2,y))
buf=BytesIO()
canvas.save(buf,format="JPEG",quality=65,optimize=True)
# The compact preview lets reviewers inspect layout without downloading all full-resolution originals.
print("BETA_VISUAL="+base64.b64encode(buf.getvalue()).decode("ascii"))
