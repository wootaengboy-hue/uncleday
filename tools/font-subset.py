"""첫 화면 글꼴 덜어내기: Pretendard 1.3.9 에서 첫 화면에 필요한 글자만 뽑아 fonts/ud-*.woff2 를 만들고
index.html 의 <!--ud-fonts--> 구간을 고쳐요. 글자 모양은 Pretendard 그대로예요.
여기에 없는 글자는 원래 Pretendard(jsdelivr 조각 글꼴)가 이어서 받아 그려요 → 새 업체가 생겨도 깨지지 않아요.
  pip install fonttools brotli  후  python tools/font-subset.py
  (OFL 규칙: 덜어낸 글꼴은 이름을 'UD Sans' 로 바꿔요. 라이선스 fonts/LICENSE-Pretendard.txt)
  러시아어 · 태국어 · 힌디어 글자는 넣지 않아요 (지금처럼 휴대폰 기본 글꼴로 보여요)"""
import io, os, re, json, hashlib, urllib.request
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.varLib import instancer

SRC = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2"
HG = re.compile("[\u3131-\u318e\uac00-\ud7a3]")
read = lambda f: open(f, encoding="utf-8").read()

def get(url, headers={}):
    return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60).read()

def db_text():
    c = read("config.js")
    u = re.search(r"https://[a-z0-9]+\.supabase\.co", c).group(0); k = re.search(r"key\W+[\"']([^\"']+)", c).group(1)   # 손님 화면에 이미 들어 있는 공개 열쇠
    h = {"apikey": k, **({"Authorization": "Bearer " + k} if k.startswith("eyJ") else {})}
    return "".join(get(u + "/rest/v1/" + q, h).decode() for q in ("shops?select=data", "search_synonyms?select=words"))

def rng(cps):
    out, cps = [], sorted(cps); i = 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1: j += 1
        out.append(f"U+{cps[i]:X}" + (f"-{cps[j]:X}" if j > i else "")); i = j + 1
    return ",".join(out)

def build(raw, want, name, out):
    f = TTFont(io.BytesIO(raw))
    have = set(f.getBestCmap()); cps = sorted(want & have)
    o = Options(); o.layout_features = ["*"]; o.name_IDs = ["*"]; o.name_languages = ["*"]; o.notdef_outline = True
    s = Subsetter(o); s.populate(unicodes=cps); s.subset(f)
    f = instancer.instantiateVariableFont(f, {"wght": (400, 400, 900)})
    for r in f["name"].names:
        if r.nameID in (1, 3, 4, 6, 16, 18, 21, 25):
            r.string = r.toUnicode().replace("Pretendard Variable", name).replace("PretendardVariable", name.replace(" ", "")).replace("Pretendard", name)
    f.flavor = "woff2"; f.save(out)
    return cps

def main():
    raw = get(SRC)
    r = lambda a, b: set(range(a, b + 1))
    latin = r(0x20, 0x7e) | r(0xa0, 0x24f) | r(0x300, 0x36f) | r(0x1e00, 0x1eff) | r(0x2000, 0x206f) | r(0x20a0, 0x20bf) | r(0x2100, 0x214f) | r(0x2190, 0x22ff) | r(0x25a0, 0x27bf)   # 화살표 · ≈ 같은 기호 · ▾ ✓
    # 다른 언어 화면에도 늘 보이는 한글 (아래쪽 소개 · 블로그 링크, 언어 이름, 업체 태그)
    mini = set("".join(HG.findall("엉클데이 소개 블로그 장소 근처 시술별 실제 가격 정리 관리자 한국어 짐보관 무료샌딩 뎁에우히")))
    files = ["index.html", "data.js", "banner.js", "shops.js", "i18n.js", "app.js", "common.js", "shop.js", "shop-rich.js", "chat.js", "account.js", "google.js", "live.js", "config.js", "md-lite.js"]
    kr = set(HG.findall("".join(read(f) for f in files) + db_text())) - mini
    faces = [("UD Sans L", "ud-latin.woff2", latin), ("UD Sans M", "ud-ko-mini.woff2", {ord(c) for c in mini}), ("UD Sans K", "ud-ko.woff2", {ord(c) for c in kr})]
    css = []
    for name, fn, want in faces:
        cps = build(raw, want, name, "fonts/" + fn)
        v = hashlib.md5(open("fonts/" + fn, "rb").read()).hexdigest()[:8]
        css.append(f'@font-face{{font-family:"{name}";font-weight:400 900;font-display:swap;src:url(fonts/{fn}?v={v}) format("woff2");unicode-range:{rng(cps)}}}')
        print(fn, len(cps), "글자", round(os.path.getsize("fonts/" + fn) / 1024), "KB")
    tail = '"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'
    css.append(f'html:root{{--font:"UD Sans L","UD Sans M",{tail}}}')
    css.append(f'html.ud-kr:root{{--font:"UD Sans L","UD Sans M","UD Sans K",{tail}}}')
    block = "<!--ud-fonts--><style>\n" + "\n".join(css) + "\n</style><!--/ud-fonts-->"
    h = open("index.html", encoding="utf-8", newline="").read()
    nl = "\r\n" if "\r\n" in h else "\n"
    h2, n = re.subn(r"<!--ud-fonts-->.*?<!--/ud-fonts-->", lambda m: block.replace("\n", nl), h, flags=re.S)
    assert n == 1, "index.html 에 <!--ud-fonts--> 구간이 없어요"
    open("index.html", "w", encoding="utf-8", newline="").write(h2)

if __name__ == "__main__":
    main()
