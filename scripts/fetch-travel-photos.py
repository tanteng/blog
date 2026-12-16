#!/usr/bin/env python3
"""从 photos.tanteng.space 抓取相册数据，生成两份 JSON。

用法（在项目根目录）:
    python3 scripts/fetch-travel-photos.py

相册站是 Next.js App Router，数据不在 HTML 里，而是放在 RSC（React Server
Components）流中 —— 形如 self.__next_f.push([1,"..."]) 的若干字符串块。这里把
这些块拼回来，再从里面取出 photos 数组与 uniqueAlbums 列表。

输出（相册更新后重跑本脚本即可，页面代码不用改）:
    data/travel.json               旅行元信息，供 layouts/_default/travel.html 渲染
    static/js/travel/photos.json   照片明细，供 static/js/travel/main.js 渲染照片墙

拆成两份是为了不让 200 多张照片的数据把页面 HTML 撑大 —— 模板只需要标题、
日期、地点这些，照片明细走独立请求，能被 CDN 长期缓存。

照片墙每段旅行只展示 MAX_PER_TRIP 张（按时间均匀抽样，覆盖整段行程），其余
由页面上的「去相册看全部」入口跳到相册站。因此 photos.json 里只放抽样后的照片，
data/travel.json 里的 count 仍是相册的完整张数。

关于坐标：照片里带 EXIF GPS 的（埃及、马来西亚）用原始 WGS-84 坐标；其余旅行
只有城市级信息，用下方 PLACES 里的城市中心坐标做示意。页面的球面是程序化点阵，
不含陆地轮廓与国界，也不加载任何地图数据源，因此不存在坐标系转换问题。
"""
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://photos.tanteng.space"
ROOT = Path(__file__).resolve().parent.parent
OUT_META = ROOT / "data" / "travel.json"
OUT_PHOTOS = ROOT / "static" / "js" / "travel" / "photos.json"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"

# 相册 slug -> 旅行展示信息。坐标为城市中心（示意用）。
PLACES = {
    "俄罗斯": {
        "title": "俄罗斯",
        "subtitle": "莫斯科 · 圣彼得堡",
        "places": [
            {"name": "莫斯科", "lat": 55.7558, "lng": 37.6173},
            {"name": "圣彼得堡", "lat": 59.9343, "lng": 30.3351},
        ],
    },
    "九寨沟": {
        "title": "九寨沟",
        "subtitle": "川西 · 九寨沟",
        "places": [{"name": "九寨沟", "lat": 33.26, "lng": 103.92}],
    },
    "韩国之旅": {
        "title": "韩国",
        "subtitle": "济州岛",
        "places": [{"name": "济州岛", "lat": 33.38, "lng": 126.55}],
    },
    "埃及之旅": {
        "title": "埃及",
        "subtitle": "开罗 · 亚历山大 · 卢克索 · 红海",
        "places": [
            {"name": "开罗", "lat": 30.0444, "lng": 31.2357},
            {"name": "亚历山大", "lat": 31.2001, "lng": 29.9187},
            {"name": "卢克索", "lat": 25.6872, "lng": 32.6396},
            {"name": "赫尔格达", "lat": 27.2579, "lng": 33.8116},
        ],
    },
    "马来西亚之旅": {
        "title": "马来西亚",
        "subtitle": "槟城 · 兰卡威",
        "places": [
            {"name": "槟城", "lat": 5.4141, "lng": 100.3288},
            {"name": "兰卡威", "lat": 6.3500, "lng": 99.8000},
        ],
    },
    "阿联酋之旅": {
        "title": "阿联酋",
        "subtitle": "迪拜 · 沙迦 · 阿布扎比",
        "places": [
            {"name": "迪拜 · 沙迦", "lat": 25.2700, "lng": 55.3300},
            {"name": "阿布扎比", "lat": 24.4539, "lng": 54.3773},
        ],
    },
    "泰国之行": {
        "title": "泰国",
        # 2025.05 这次是曼谷、芭提雅、沙美岛；清迈是另一次（about 页记的「泰国 * 2」），
        # 没有单独相册，所以在地图上单独标一个点，照片墙只有这次的。
        "subtitle": "曼谷 · 芭提雅 · 沙美岛 · 清迈",
        "places": [
            {"name": "曼谷 · 芭提雅 · 沙美岛", "lat": 13.1000, "lng": 100.9000},
            {"name": "清迈", "lat": 18.7883, "lng": 98.9853},
        ],
    },
    # 港澳与西安的相册是多次旅行累积的（香港 2023.04–2026.09、澳门 2024.07–2026.03、
    # 西安 2023.09–12），页面上按相册的起止日期显示，不拆成多段。
    "香港": {
        "title": "香港",
        "subtitle": "香港",
        "places": [{"name": "香港", "lat": 22.3193, "lng": 114.1694}],
    },
    "澳门": {
        "title": "澳门",
        "subtitle": "澳门",
        "places": [{"name": "澳门", "lat": 22.1987, "lng": 113.5439}],
    },
    "西安": {
        "title": "西安",
        "subtitle": "西安",
        "places": [{"name": "西安", "lat": 34.3416, "lng": 108.9398}],
    },
}

HOME = {"name": "深圳", "lat": 22.5431, "lng": 114.0579}

# 没有对应相册的足迹：about 页里有记录、相册站暂时还没有的旅行。
# 这些只参与地图（城市光点、弧线、标签），照片墙和筛选 chips 都不渲染；
# 字段与相册旅行保持一致，count 为 0、start/end/albumUrl 为空。
# 之后相册补上了，把条目挪进 PLACES + TRIP_STYLE 即可。
#
# 相距几十到几百公里的城市群（关西三城、泰国三城）在地球尺度上光点会重叠，
# 标签也挤不下（东南亚一带还有槟城、兰卡威、巴厘岛、深圳），所以各合并成一个
# 标记，名字写全，坐标取几城的中间位置。
MANUAL_TRIPS = [
    {
        "id": "japan",
        "color": "#f687b3",
        "title": "日本",
        "subtitle": "大阪 · 奈良 · 京都",
        "places": [
            {"name": "大阪 · 奈良 · 京都", "lat": 34.8000, "lng": 135.6900},
        ],
    },
    {
        "id": "indonesia",
        "color": "#4fd1c5",
        "title": "印尼",
        "subtitle": "巴厘岛",
        "places": [{"name": "巴厘岛", "lat": -8.4095, "lng": 115.1889}],
    },
    {
        "id": "changbaishan",
        "color": "#b2f5ea",
        "title": "长白山",
        "subtitle": "长白山",
        "places": [{"name": "长白山", "lat": 42.0062, "lng": 128.0574}],
    },
    {
        "id": "xishuangbanna",
        "color": "#9ae6b4",
        "title": "西双版纳",
        "subtitle": "西双版纳",
        "places": [{"name": "西双版纳", "lat": 22.0088, "lng": 100.7972}],
    },
    {
        "id": "guilin",
        "color": "#c4b5fd",
        "title": "桂林",
        "subtitle": "桂林",
        "places": [{"name": "桂林", "lat": 25.2736, "lng": 110.2902}],
    },
]

# 每段旅行在页面上最多展示几张（其余跳转相册站）
MAX_PER_TRIP = 10

# 相册 slug -> 页面用的 ASCII id 与配色（模板和前端共用同一份）
TRIP_STYLE = {
    "马来西亚之旅": {"id": "malaysia", "color": "#63b3ed"},
    "埃及之旅": {"id": "egypt", "color": "#f6ad55"},
    "韩国之旅": {"id": "korea", "color": "#68d391"},
    "九寨沟": {"id": "jiuzhaigou", "color": "#b794f4"},
    "俄罗斯": {"id": "russia", "color": "#fc8181"},
    "阿联酋之旅": {"id": "uae", "color": "#fb923c"},
    "泰国之行": {"id": "thailand", "color": "#f6e05e"},
    "香港": {"id": "hongkong", "color": "#fbd38d"},
    "澳门": {"id": "macau", "color": "#fed7e2"},
    "西安": {"id": "xian", "color": "#fca5a5"},
}

# 暂不在 travel 页展示的相册 slug。
# 没在 PLACES + TRIP_STYLE 里登记的相册会被兜底生成（中文 id、默认配色、无地点、
# 无副标题），在地图上没有光点，样式也和别的旅行不一致 —— 与其半成品上线，不如先跳过。
# 想展示时：把条目补进 PLACES + TRIP_STYLE，再从这里删掉即可。
EXCLUDE_SLUGS = {
    "胶片下的香港",
}


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as resp:
        return resp.read().decode("utf-8")


def rsc_stream(html):
    """把 self.__next_f.push([1,"..."]) 的字符串块还原成一段连续文本。"""
    blocks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, re.S)
    return "".join(json.loads('"' + b + '"') for b in blocks)


def json_array_at(text, key):
    """从 RSC 文本里取出 key 对应的数组（括号配平，避开字符串内的括号）。"""
    out = []
    for m in re.finditer('"' + re.escape(key) + r'":\[', text):
        start = text.index("[", m.start())
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            ch = text[i]
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
                continue
            if ch == '"':
                in_str = True
            elif ch in "[{":
                depth += 1
            elif ch in "]}":
                depth -= 1
                if depth == 0:
                    try:
                        out.extend(json.loads(text[start:i + 1]))
                    except json.JSONDecodeError:
                        pass
                    break
    return out


def json_object_at(text, key):
    """从 RSC 文本里取出 key 对应的第一个对象（括号配平，避开字符串内的括号）。"""
    m = re.search('"' + re.escape(key) + r'":\{', text)
    if not m:
        return None
    start = text.index("{", m.start())
    depth, in_str, esc = 0, False, False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(text[start:i + 1])
                except json.JSONDecodeError:
                    return None
    return None


def album_by_slug(text, slug):
    """从相册页 RSC 里取出指定 slug 的 album 对象。

    相册页里 `"album":{...}` 会出现多次：侧栏相册列表（uniqueAlbums）里每个相册一个，
    当前相册自身还有一个。必须按 slug 匹配 —— 取第一个会拿到列表首项，
    之前就因此把俄罗斯的 description 丢成了空。
    """
    for m in re.finditer(r'"album":\{', text):
        obj = json_object_at(text[m.start():], "album")
        if obj and obj.get("slug") == slug:
            return obj
    return None


def fetch_album_photos(album_id):
    """走公开 API 取相册的全部照片。

    不能从相册页 RSC 里取：相册页按 INFINITE_SCROLL_GRID_INITIAL（60）分页，
    RSC 里最多拼到 100 张，香港 140 张只能拿到最近的 100 张（2023–2025 的全丢）。
    /api/photos 的 album 过滤认的是 album.id，不是 slug；默认已排除 hidden。

    请求带一个时间戳参数绕过 CDN 缓存：该接口的响应头是
    `public, s-maxage=300, stale-while-revalidate=86400`，在相册站改了照片日期后的
    几分钟内，CDN 仍会返回旧值（实测：照片页已是新日期，API 仍是旧的，
    加 `Cache-Control: no-cache` 请求头无效，只有换 query 才拿得到新数据）。
    """
    q = urllib.parse.quote(json.dumps({"album": {"id": album_id}, "limit": 1000}))
    return json.loads(fetch("/api/photos?q=" + q + "&_t=%d" % int(time.time())))


def pick(photo):
    """只保留页面用得到的字段，减小 JSON 体积。"""
    return {
        "id": photo["id"],
        "url": photo["url"],
        "t": photo.get("title") or "",
        "c": photo.get("caption") or "",
        "w": photo.get("width"),
        "h": photo.get("height"),
        "at": photo.get("takenAtNaive") or "",
        "make": photo.get("make") or "",
        "model": photo.get("model") or "",
        "lens": photo.get("lensModel") or "",
        "fl": photo.get("focalLengthIn35MmFormat") or photo.get("focalLength"),
        "fn": photo.get("fNumber"),
        "iso": photo.get("iso"),
        "sh": photo.get("exposureTime"),
        "lat": photo.get("latitude"),
        "lng": photo.get("longitude"),
        "tags": photo.get("tags") or [],
    }


def camera_label(photo):
    make, model = photo.get("make") or "", photo.get("model") or ""
    if not model:
        return ""
    if make and not model.lower().startswith(make.lower()):
        return f"{make} {model}"
    return model


def sample(items, k):
    """从 n 张里按顺序均匀取 k 张（保留首尾），让 10 张也能覆盖整段行程。"""
    n = len(items)
    if n <= k:
        return items
    step = (n - 1) / (k - 1)
    return [items[round(i * step)] for i in range(k)]


def main():
    # 相册 slug 以 PLACES 登记的为准，逐个直接抓相册页。
    # 不依赖首页的 uniqueAlbums：相册站首页是 force-static 静态页，新建相册后
    # 要等 revalidate 才会重新生成，首页列表可能滞后（泰国之行就遇到过）。
    slugs = [s for s in PLACES if s not in EXCLUDE_SLUGS]
    # 首页里多出来的、还没登记的相册也一并抓，避免漏掉（用默认标题与配色）
    for entry in json_array_at(rsc_stream(fetch("/")), "uniqueAlbums"):
        slug = entry["album"]["slug"]
        if slug not in slugs and slug not in EXCLUDE_SLUGS:
            slugs.append(slug)

    trips = []
    for slug in slugs:
        text = rsc_stream(fetch("/album/" + urllib.parse.quote(slug)))
        album = album_by_slug(text, slug) or {"title": slug, "slug": slug, "description": None}
        photos = fetch_album_photos(album["id"]) if album.get("id") else json_array_at(text, "photos")
        # 只跳过 hidden；excludeFromFeeds 的照片在相册页里照常显示（只是不进首页 feed），要保留
        seen, unique = set(), []
        for p in photos:
            if p["id"] in seen or p.get("hidden"):
                continue
            seen.add(p["id"])
            unique.append(p)
        unique.sort(key=lambda p: p.get("takenAtNaive") or "")

        dates = [p["takenAtNaive"][:10] for p in unique if p.get("takenAtNaive")]
        cameras = {}
        for p in unique:
            label = camera_label(p)
            if label:
                cameras[label] = cameras.get(label, 0) + 1
        geo = sum(1 for p in unique if p.get("latitude") is not None)
        meta = PLACES.get(slug, {"title": album["title"], "subtitle": "", "places": []})
        style = TRIP_STYLE.get(slug, {"id": re.sub(r"\W+", "-", slug).strip("-") or "trip", "color": "#7fb3d5"})

        picked = sample(unique, MAX_PER_TRIP)
        trips.append({
            "id": style["id"],
            "color": style["color"],
            "slug": slug,
            "title": meta["title"],
            "subtitle": meta["subtitle"],
            "description": album.get("description") or "",
            "albumUrl": BASE + "/album/" + urllib.parse.quote(slug),
            "start": min(dates) if dates else "",
            "end": max(dates) if dates else "",
            "count": len(unique),
            "shown": len(picked),
            "geoCount": geo,
            "places": meta["places"],
            "cameras": sorted(cameras.items(), key=lambda kv: -kv[1]),
            "photos": [pick(p) for p in picked],
        })

    trips.sort(key=lambda t: t["start"], reverse=True)
    total = sum(t["count"] for t in trips)

    # 无相册的足迹排在有相册的之后，字段对齐（count 0 表示照片墙不渲染）
    manual = [
        {
            "id": t["id"],
            "color": t["color"],
            "slug": "",
            "title": t["title"],
            "subtitle": t["subtitle"],
            "description": "",
            "albumUrl": "",
            "start": "",
            "end": "",
            "count": 0,
            "shown": 0,
            "geoCount": 0,
            "places": t["places"],
            "cameras": [],
        }
        for t in MANUAL_TRIPS
    ]
    all_trips = trips + manual

    meta = {
        "source": BASE,
        "home": HOME,
        "total": total,
        "trips": [{k: v for k, v in t.items() if k != "photos"} for t in all_trips],
    }
    photos = {
        "total": total,
        "trips": [
            {
                "id": t["id"],
                "slug": t["slug"],
                "title": t["title"],
                "color": t["color"],
                "count": t["count"],
                "photos": t["photos"],
            }
            for t in trips
        ],
    }

    # photos.json 的内容哈希写进 travel.json，前端按 ?v=<hash> 请求。
    # photos.json 没有 Cache-Control（只有 etag/last-modified），浏览器和 CDN 都会长期
    # 缓存；内容变了而 URL 没变，就出现「HTML 已是新版、photos.json 还是旧版」——
    # 新区块有标题但照片墙空白（版本撕裂）。带上内容哈希后，内容不变 URL 不变，
    # 内容一变 URL 跟着变，HTML 与数据文件始终绑定在同一版本。
    photos_text = json.dumps(photos, ensure_ascii=False, indent=1) + "\n"
    meta["photosVersion"] = hashlib.md5(photos_text.encode("utf-8")).hexdigest()[:8]

    OUT_META.parent.mkdir(parents=True, exist_ok=True)
    OUT_META.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    OUT_PHOTOS.parent.mkdir(parents=True, exist_ok=True)
    OUT_PHOTOS.write_text(photos_text, encoding="utf-8")
    for path in (OUT_META, OUT_PHOTOS):
        print(f"写入 {path.relative_to(ROOT)}  {path.stat().st_size / 1024:.1f} KB")
    print(f"photos.json 版本号 {meta['photosVersion']}")

    print(f"共 {len(trips)} 段有相册的旅行 / {total} 张照片（页面每段展示 {MAX_PER_TRIP} 张）"
          f"，另有 {len(manual)} 段只在地图上标记的足迹")
    for t in trips:
        print(f"  {t['start']} ~ {t['end']}  {t['title']:<6} {t['count']:>3} 张（展示 {t['shown']}）  "
              f"带坐标 {t['geoCount']:>2}  相机 {', '.join(c for c, _ in t['cameras'])}")
    for t in manual:
        print(f"  （无相册）          {t['title']:<6}   地图标记 {len(t['places'])} 个城市："
              f"{'、'.join(p['name'] for p in t['places'])}")


if __name__ == "__main__":
    main()
