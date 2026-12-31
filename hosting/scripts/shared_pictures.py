"""
Small copies of the SKU pictures for the shareable link, which may not show pictures from other sites
(Ravi, 24 Dec: "make the product pictures show on this link"). `python shared_pictures.py <folder>` reads
<folder>/shared-data/sku.json and writes <folder>/pictures/: index.json (web link -> number) and packs of
pictures by number. Copies already made are kept in node_modules/.shared-pictures, so the next run is quick.

Errors: a picture that cannot be copied is left out and counted; its SKU shows an empty frame. When more than
one in ten fails it stops loudly, because then the internet is the trouble and not the pictures.
"""
import base64, hashlib, io, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageOps

KEPT = Path(__file__).resolve().parent.parent.parent / 'node_modules/.shared-pictures'
# the longest side, how strongly it is squeezed, and how many go in one file: these two numbers are also in frontend/modules/masters/sku/pictures/sharedPictures.ts
SIZES = {'small': (104, 60, 200), 'large': (400, 50, 40)}
WAIT_S, TRIES, AT_ONCE = 20, 3, 12
MOST_FAILED = 0.1


def smaller_link(link):
    """Amazon and Shopify hand out a smaller picture when asked, so far less is downloaded."""
    if 'm.media-amazon.com' in link:
        return re.sub(r'(\._[^/]*_)?\.(jpg|jpeg|png)$', r'._SL600_.\2', link)
    if 'cdn.shopify.com' in link:
        return link + ('&' if '?' in link else '?') + 'width=600'
    return link


def fetch(link):
    for attempt in range(TRIES):
        try:
            request = urllib.request.Request(link, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'image/*'})
            with urllib.request.urlopen(request, timeout=WAIT_S) as answer:
                return answer.read()
        except Exception:
            if attempt == TRIES - 1:
                raise
            time.sleep(2 ** attempt)


def squeezed(picture, side, quality):
    small = picture.copy()
    small.thumbnail((side, side), Image.LANCZOS)
    out = io.BytesIO()
    small.save(out, 'WEBP', quality=quality, method=6)
    return out.getvalue()


def copy_of(link):
    """{size: bytes} of one picture, or None when it cannot be copied."""
    name = hashlib.sha1(link.encode()).hexdigest()
    files = {size: KEPT / f'{name}-{side}-{quality}.webp' for size, (side, quality, _) in SIZES.items()}
    if not all(file.exists() for file in files.values()):
        try:
            picture = ImageOps.exif_transpose(Image.open(io.BytesIO(fetch(smaller_link(link)))))
            if picture.mode in ('RGBA', 'LA', 'P'):
                clear = picture.convert('RGBA')
                picture = Image.alpha_composite(Image.new('RGBA', clear.size, 'white'), clear)
            picture = picture.convert('RGB')
            for size, file in files.items():
                file.write_bytes(squeezed(picture, *SIZES[size][:2]))
        except Exception as error:
            print(f'not copied: {link} ({error})')
            return None
    return {size: file.read_bytes() for size, file in files.items()}


def main(folder):
    KEPT.mkdir(parents=True, exist_ok=True)
    rows = json.loads((folder / 'shared-data/sku.json').read_text('utf-8'))['rows']
    links = list(dict.fromkeys(p['src'] for row in rows for p in row.get('pictures', []) if p['src'].startswith('http')))
    with ThreadPoolExecutor(AT_ONCE) as pool:
        copies = [(link, copy) for link, copy in zip(links, pool.map(copy_of, links)) if copy]
    if len(copies) < len(links) * (1 - MOST_FAILED):
        sys.exit(f'Only {len(copies)} of {len(links)} pictures could be copied. Check the internet and run it again.')

    out = folder / 'pictures'
    out.mkdir(exist_ok=True)
    (out / 'index.json').write_text(json.dumps({link: n for n, (link, _) in enumerate(copies)}), 'utf-8')
    for size, (_, _, per_pack) in SIZES.items():
        for start in range(0, len(copies), per_pack):
            pack = [base64.b64encode(copy[size]).decode() for _, copy in copies[start:start + per_pack]]
            (out / f'{size}-{start // per_pack}.json').write_text(json.dumps(pack), 'utf-8')
    total = sum(file.stat().st_size for file in out.iterdir())
    print(f'pictures: {len(copies)} of {len(links)} copied, {total / 1e6:.1f} MB in {len(list(out.iterdir()))} files')


main(Path(sys.argv[1]))
