"""지도 사진 핀 만들기: 업체 대표 사진(shop.img)을 96×96 작은 webp 로 만들어 images/pins/ 에 둬요 (화면에는 48px).

사용: python tools/pin-thumbs.py share.json   (share.json 은 node tools/share-dump.js share.json 으로 만들어요)
- 우리 사이트 사진만 써요: 저장소 images/ 아래 파일, 또는 우리 Supabase 저장소 images 버킷. 다른 주소는 건너뛰어요.
- 파일 이름 = <업체 id>-<사진 주소 + 자르는 위치의 해시>.webp (map.js 의 pinFile 과 같은 계산). 사진을 바꾸면 새 파일이 생겨요.
- 이미 있는 파일은 다시 만들지 않아요. 안 쓰는 파일은 DB 에서 읽었을 때만 지워요.
"""
import io, json, os, re, sys, urllib.parse, urllib.request
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "images", "pins")
SIZE = 96


def pin_hash(text):
    h = 0
    for unit in memoryview(text.encode("utf-16-le")).cast("H"):
        h = (h * 31 + unit) & 0xFFFFFFFF
    return format(h, "08x")


def pin_name(shop):
    sid = re.sub(r"[^a-z0-9-]", "", str(shop.get("id", "")).lower())
    return f"{sid}-{pin_hash(str(shop.get('img', '')) + '|' + str(shop.get('imgPos') or ''))}.webp"


def read_source(src, supa_url):
    if src.startswith(supa_url.rstrip("/") + "/storage/v1/object/public/images/"):
        with urllib.request.urlopen(src, timeout=30) as r:
            data = r.read(15 * 1024 * 1024 + 1)
        if len(data) > 15 * 1024 * 1024:
            raise ValueError("파일이 너무 커요")
        return data
    if not re.match(r"^[a-z]+:", src, re.I):
        path = os.path.realpath(os.path.join(ROOT, urllib.parse.unquote(src.split("?")[0]).lstrip("/")))
        if not path.startswith(os.path.realpath(os.path.join(ROOT, "images")) + os.sep):
            raise ValueError("images 폴더 밖이에요")
        with open(path, "rb") as f:
            return f.read()
    raise ValueError("우리 사진 저장소가 아니에요")


def make(data, pos):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, im)
    im = im.convert("RGB")
    m = re.fullmatch(r"([0-9.]+)% ([0-9.]+)%", str(pos or ""))
    px, py = (float(m.group(1)) / 100, float(m.group(2)) / 100) if m else (0.5, 0.5)
    side = min(im.size)
    x = round((im.width - side) * min(max(px, 0), 1))
    y = round((im.height - side) * min(max(py, 0), 1))
    return im.crop((x, y, x + side, y + side)).resize((SIZE, SIZE), Image.LANCZOS)


def main():
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    shops = [s for s in data["shops"] if s.get("id") and not s.get("hidden") and isinstance(s.get("img"), str) and s["img"] and not s["img"].startswith("data:")]
    os.makedirs(OUT, exist_ok=True)
    keep, made, failed = set(), 0, []
    for s in shops:
        name = pin_name(s)
        keep.add(name)
        path = os.path.join(OUT, name)
        if os.path.exists(path):
            continue
        try:
            make(read_source(s["img"], data["supa"]["url"]), s.get("imgPos")).save(path, "WEBP", quality=70, method=6)
            made += 1
        except Exception as e:
            failed.append(f"{s['id']}: {e}")
    removed = 0
    if data.get("src") == "db" and shops:
        for f in os.listdir(OUT):
            if f.endswith(".webp") and f not in keep:
                os.remove(os.path.join(OUT, f))
                removed += 1
    sizes = [os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)]
    print(f"핀 사진: 업체 {len(shops)} · 새로 {made} · 지움 {removed} · 실패 {len(failed)} · 파일 {len(sizes)}개 {sum(sizes) // 1024}KB (가장 큰 것 {max(sizes, default=0) // 1024}KB)")
    for line in failed:
        print("  건너뜀", line)


if __name__ == "__main__":
    main()
