"""Downloads the public reference pictures of the stash, and what is in each: data only, nothing of it is run.

    python3 scripts/wealth-fixtures.py <new directory>
    WEALTH_FIXTURES=<that directory> npx vitest run src/wealth/reader

Needs Pillow. scripts/wealth-digits.mjs learns the digits from the same directory.
"""

import io
import pathlib
import sys
import urllib.request

from PIL import Image

SOURCE = ("https://raw.githubusercontent.com/greesyB/Exiled-Exchange-2-stashvalue/"
          "6c88b48e6702f85fee52ff73da7b3e070540cd45/main/test/stash")
PICTURES = {
    "non-currency": "1920x1080/runes",
    "currency": "1920x1080/currency",
    "1080_currency_text_large": "1920x1080/currency_text_large",
    "1080_currency_text_verylarge": "1920x1080/currency_text_verylarge",
    "currency_art_near_count": "2560x1440/currency_art_near_count",
    "currency_art_under_count": "2560x1440/currency_art_under_count",
    "1440_currency_text_large": "2560x1440/currency_text_large",
    "1440_currency_text_verylarge": "2560x1440/currency_text_verylarge",
}


def download(path: str) -> bytes:
    with urllib.request.urlopen(f"{SOURCE}/{path}") as answer:
        return answer.read()


directory = pathlib.Path(sys.argv[1])
directory.mkdir(parents=True)
for name, path in PICTURES.items():
    (directory / f"wealth-{name}-expected.json").write_bytes(download(f"expected/{path}.json"))
    red, green, blue, alpha = Image.open(io.BytesIO(download(f"samples/{path}.jpg"))).convert("RGBA").split()
    (directory / f"wealth-{name}.bgra").write_bytes(Image.merge("RGBA", (blue, green, red, alpha)).tobytes())
    print(name)
