#!/usr/bin/env python3
"""
Fetch, optimize, and bundle 100% REAL game assets & structured data for:
  1. The Binding of Isaac: Rebirth / Repentance+ (Items & Bosses from bindingofisaacrebirth.wiki.gg)
  2. Slay the Spire 2 (Relics, Text-Free Card Portraits & Blank Card Frames from spire-codex.com)

Run from repository root:
    python3 tools/build_assets.py
"""

from __future__ import annotations

import concurrent.futures
import html as html_lib
import io
import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
ASSETS_DIR = ROOT / "assets"
ISAAC_ITEM_DIR = ASSETS_DIR / "isaac" / "items"
ISAAC_BOSS_DIR = ASSETS_DIR / "isaac" / "bosses"
STS2_RELIC_DIR = ASSETS_DIR / "sts2" / "relics"
STS2_CARD_DIR = ASSETS_DIR / "sts2" / "cards"
STS2_FRAME_DIR = ASSETS_DIR / "sts2" / "frames"

for d in [DATA_DIR, ISAAC_ITEM_DIR, ISAAC_BOSS_DIR, STS2_RELIC_DIR, STS2_CARD_DIR, STS2_FRAME_DIR]:
    d.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": "RoguelikeQuizFanProject/1.0 (https://github.com/landrcy/roguelike-quiz; educational fan trivia)"
}

WIKI_BASE = "https://bindingofisaacrebirth.wiki.gg"
CODEX_BASE = "https://spire-codex.com"
CODEX_CDN = "https://cdn.spire-codex.com"


def fetch_bytes(url: str, retries: int = 4, timeout: int = 25) -> bytes:
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as e:
            last_err = e
            time.sleep(0.7 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def slugify(text: str) -> str:
    s = html_lib.unescape(text).lower().strip()
    s = s.replace("???", "blue_baby").replace("<3", "less_than_three")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s or "item"


def clean_wiki_html(fragment: str) -> str:
    """Clean MediaWiki cell HTML to readable Repentance+ plain text."""
    # Remove old-DLC alternative blocks (<span class="cf-context-alt">...</span>)
    s = re.sub(r'<span[^>]*class="[^"]*cf-context-alt[^"]*"[^>]*>.*?</span>', "", fragment, flags=re.S)
    # Remove dlc-slideshow old <dt>/<dd>, keeping the final <dd> value
    def keep_last_dd(m):
        dds = re.findall(r"<dd[^>]*>(.*?)</dd>", m.group(0), flags=re.S)
        return dds[-1] if dds else ""
    s = re.sub(r'<div[^>]*class="[^"]*dlc-slideshow[^"]*"[^>]*>.*?</div>', keep_last_dd, s, flags=re.S)
    # Remove <br> prefixed by old-DLC "Removed in..." clauses if split by <br>
    parts = re.split(r"<br\s*/?>", s)
    kept_parts = []
    for p in parts:
        if 'title="Removed in ' in p and 'title="Added in ' not in p:
            continue
        kept_parts.append(p)
    s = " ".join(kept_parts) if kept_parts else s
    # Replace remaining tags with space and unescape entities
    s = re.sub(r"<[^>]+>", " ", s)
    s = html_lib.unescape(s)
    s = s.replace("\u200d", "").replace("\xa0", " ")
    # Remove stray leading slashes from removed alt text (e.g., " / 15")
    s = re.sub(r"\s+/\s+(?=\d)", " ", s)
    s = re.sub(r"\s+([.,;:!?])", r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_latest_quality(td_html: str) -> int | None:
    dds = re.findall(r"<dd[^>]*>\s*(\d+)\s*</dd>", td_html, flags=re.S)
    if dds:
        return int(dds[-1])
    plain = re.sub(r"<[^>]+>", " ", td_html)
    nums = re.findall(r"\b([0-4])\b", plain)
    return int(nums[-1]) if nums else None


def build_isaac_items() -> list[dict]:
    print("[1/5] Fetching Binding of Isaac Items from bindingofisaacrebirth.wiki.gg ...")
    api_url = f"{WIKI_BASE}/api.php?action=parse&page=Items&prop=text&format=json"
    html = json.loads(fetch_bytes(api_url))["parse"]["text"]["*"]
    tables = re.findall(r'<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>(.*?)</table>', html, re.S)
    assert len(tables) >= 2, f"Expected >=2 item tables, found {len(tables)}"

    items = []
    seen_ids = set()
    download_jobs = []

    for kind, tb in [("active", tables[0]), ("passive", tables[1])]:
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tb, re.S)
        for row in rows[1:]:
            tds = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)
            if len(tds) < 5:
                continue
            m_name = re.search(r'<a[^>]*title="([^"]+)"[^>]*>([^<]+)</a>', tds[0])
            raw_name = m_name.group(2) if m_name else re.sub(r"<[^>]+>", "", tds[0])
            name = html_lib.unescape(raw_name).replace("\u200d", "").strip()
            if not name:
                continue

            item_id = clean_wiki_html(tds[1])
            m_num = re.search(r"5\.100\.(\d+)", item_id)
            num_id = int(m_num.group(1)) if m_num else len(items) + 1
            uid = f"c{num_id}"
            if uid in seen_ids:
                uid = f"c{num_id}_{slugify(name)}"
            seen_ids.add(uid)

            # Collect first Collectible_* icon in td[2]
            m_img = re.search(r'<img[^>]+src="(/images/[^"]+)"', tds[2])
            if not m_img:
                continue
            src_path = m_img.group(1)
            img_url = WIKI_BASE + src_path

            # Recharge info for active items
            recharge = None
            if kind == "active":
                m_rc = re.search(r'<img[^>]+alt="([^"]+)"[^>]+src="/images/Recharge_[^"]+"', tds[2])
                if not m_rc:
                    m_rc = re.search(r'<img[^>]+src="/images/Recharge_[^"]+"[^>]+title="([^"]+)"', tds[2])
                if m_rc:
                    recharge = html_lib.unescape(m_rc.group(1)).strip()

            quote = clean_wiki_html(tds[3])
            desc = clean_wiki_html(tds[4])
            quality = extract_latest_quality(tds[5]) if len(tds) > 5 else None

            out_rel = f"assets/isaac/items/{uid}.png"
            out_abs = ROOT / out_rel

            aliases = []
            low = name.lower()
            if low.startswith("the "):
                aliases.append(name[4:])
            if name == "<3":
                aliases.extend(["Less Than Three", "Heart"])
            elif "???" in name:
                aliases.append(name.replace("???", "Blue Baby"))
            elif name == "1up!":
                aliases.extend(["1-up", "1 up", "One Up"])
            elif name == "20/20":
                aliases.extend(["20 20", "Twenty Twenty"])
            elif name == "S.C.A.R.E.":
                aliases.append("SCARE")
            elif name == "C.H.A.D.":
                aliases.append("CHAD")
            elif name == "B.F.F.s!":
                aliases.extend(["BFFs", "BFF"])
            elif name == "B.O.B.'s Brain" or name == "Bob's Brain":
                aliases.append("Bobs Brain")
            elif name == "Smb Super Fan" or name == "SMB Super Fan":
                aliases.append("Super Meat Boy")
            elif name == "PhD":
                aliases.append("PHD")

            entry = {
                "id": uid,
                "num": num_id,
                "name": name,
                "kind": kind,
                "quality": quality if quality is not None else 1,
                "recharge": recharge,
                "quote": quote,
                "desc": desc,
                "aliases": aliases,
                "img": out_rel,
            }
            items.append(entry)
            if not out_abs.exists() or out_abs.stat().st_size == 0:
                download_jobs.append((img_url, out_abs))

    print(f"  Parsed {len(items)} Isaac items ({sum(1 for i in items if i['kind']=='passive')} passive, {sum(1 for i in items if i['kind']=='active')} active). Downloading {len(download_jobs)} sprites...")

    def dl_png(job):
        u, dest = job
        data = fetch_bytes(u)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        # Keep authentic crisp pixel art PNG
        im.save(dest, format="PNG", optimize=True)
        return dest.name

    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(dl_png, j) for j in download_jobs]
        for idx, f in enumerate(concurrent.futures.as_completed(futs), 1):
            try:
                f.result()
            except Exception as e:
                failed += 1
                print("  WARN item sprite fail:", e)
            if idx % 150 == 0 or idx == len(futs):
                print(f"    Isaac items downloaded: {idx}/{len(futs)}")

    # Filter out any item whose file failed
    items = [it for it in items if (ROOT / it["img"]).exists() and (ROOT / it["img"]).stat().st_size > 0]
    items.sort(key=lambda x: x["num"])
    (DATA_DIR / "isaac_items.json").write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  Saved {len(items)} Isaac items (failed: {failed}).")
    return items


CHAPTER_GROUP_MAP = {
    "Chapter 1": "Chapter 1 · Basement / Cellar",
    "Chapter 1.5": "Chapter 1.5 · Downpour / Dross",
    "Chapter 2": "Chapter 2 · Caves / Catacombs",
    "Chapter 2.5": "Chapter 2.5 · Mines / Ashpit",
    "Chapter 3": "Chapter 3 · Depths / Necropolis",
    "Chapter 3.5": "Chapter 3.5 · Mausoleum / Gehenna",
    "Chapter 4": "Chapter 4 · Womb / Utero",
    "Corpse": "Corpse (Alt Chapter 4)",
    "???": "Blue Womb (Hush)",
    "Chapter 5": "Chapter 5 · Sheol / Cathedral",
    "Chapter 6": "Chapter 6 · Dark Room / Chest",
    "The Void": "The Void",
    "Home": "Home (Final Route)",
    "Greed Mode": "Greed Mode",
}


def build_isaac_bosses() -> list[dict]:
    print("[2/5] Fetching Binding of Isaac Bosses from bindingofisaacrebirth.wiki.gg ...")
    api_url = f"{WIKI_BASE}/api.php?action=parse&page=Bosses&prop=text&format=json"
    html = json.loads(fetch_bytes(api_url))["parse"]["text"]["*"]

    m = re.search(r'<table[^>]*class="[^"]*nav-box[^"]*"[^>]*>(.*?)</table>', html, re.S)
    assert m, "Could not find Bosses nav-box table!"
    nav = m.group(1)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", nav, re.S)

    boss_map: dict[str, dict] = {}
    boss_order: list[str] = []

    for r in rows:
        th = re.search(r"<th[^>]*>(.*?)</th>", r, re.S)
        td = re.search(r"<td[^>]*>(.*?)</td>", r, re.S)
        if not th or not td:
            continue
        chap_raw = " ".join(re.sub(r"<[^>]+>", " ", html_lib.unescape(th.group(1))).split())
        if chap_raw == "Bosses" or not chap_raw:
            continue
        chap_label = CHAPTER_GROUP_MAP.get(chap_raw, chap_raw)

        # Match each boss entry (img + link)
        pairs = re.findall(
            r'<img[^>]+src="(/images/[^"]+)"[^>]*>.*?<a[^>]+href="/wiki/([^"]+)"[^>]*title="([^"]+)"[^>]*>([^<]+)</a>',
            td.group(1),
            re.S,
        )
        for src, href, title, label in pairs:
            if any(x in src for x in ["Dlc_", "Stage_"]):
                continue
            name = html_lib.unescape(label).replace("\u200d", "").strip()
            wiki_title = html_lib.unescape(title).strip()
            if not name:
                continue
            key = name.lower()
            if key not in boss_map:
                slug = slugify(name)
                if slug in [b["id"] for b in boss_map.values()]:
                    slug = slug + "_boss"
                aliases = []
                if name.lower().startswith("the "):
                    aliases.append(name[4:])
                if name == "???":
                    aliases.extend(["Blue Baby", "Blue Baby (Boss)"])
                elif name == "C.H.A.D.":
                    aliases.append("CHAD")
                elif name == "Mom's Heart":
                    aliases.append("It Lives")
                elif name == "Larry Jr.":
                    aliases.append("Larry Jr")
                elif name == "Gurdy Jr.":
                    aliases.append("Gurdy Jr")
                elif name == "Mr. Fred":
                    aliases.append("Mr Fred")
                elif name == "Min-Min":
                    aliases.append("Min Min")
                elif name == "Ultra Greed":
                    aliases.append("Ultra Greedier")

                boss_map[key] = {
                    "id": slug,
                    "name": name,
                    "wikiTitle": wiki_title,
                    "chapters": [chap_raw],
                    "chapterLabels": [chap_label],
                    "isFinal": chap_raw in {"???", "Chapter 5", "Chapter 6", "The Void", "Home", "Greed Mode"} or name in {"Mom", "Mom's Heart", "Mother"},
                    "aliases": aliases,
                    "desc": "",
                    "imgUrl": WIKI_BASE + src,
                    "img": f"assets/isaac/bosses/{slug}.png",
                }
                boss_order.append(key)
            else:
                if chap_raw not in boss_map[key]["chapters"]:
                    boss_map[key]["chapters"].append(chap_raw)
                    boss_map[key]["chapterLabels"].append(chap_label)

    bosses = [boss_map[k] for k in boss_order]
    print(f"  Parsed {len(bosses)} unique Isaac bosses. Fetching short wiki descriptions in batches...")

    # Fetch 2-sentence extracts in batches of 20 titles (MediaWiki max exlimit)
    titles_list = [b["wikiTitle"] for b in bosses]
    extracts: dict[str, str] = {}
    for i in range(0, len(titles_list), 20):
        batch = titles_list[i:i + 20]
        url = f"{WIKI_BASE}/api.php?" + urllib.parse.urlencode({
            "action": "query",
            "titles": "|".join(batch),
            "prop": "extracts",
            "exintro": 1,
            "explaintext": 1,
            "exsentences": 2,
            "exlimit": 20,
            "redirects": 1,
            "format": "json",
        })
        try:
            res = json.loads(fetch_bytes(url))
            norm = {n["from"]: n["to"] for n in res.get("query", {}).get("normalized", [])}
            redir = {r["from"]: r["to"] for r in res.get("query", {}).get("redirects", [])}
            by_title = {}
            for p in res.get("query", {}).get("pages", {}).values():
                if "title" in p and "extract" in p:
                    txt = p["extract"].replace("\u200d", "").strip()
                    txt = re.sub(r"\s+", " ", txt)
                    by_title[p["title"]] = txt
            for t in batch:
                resolved = redir.get(norm.get(t, t), norm.get(t, t))
                if resolved in by_title:
                    extracts[t] = by_title[resolved]
        except Exception as e:
            print("  WARN boss extract batch fail:", e)

    download_jobs = []
    for b in bosses:
        b["desc"] = extracts.get(b["wikiTitle"], f"A boss encountered in {', '.join(b['chapterLabels'])}.")
        dest = ROOT / b["img"]
        if not dest.exists() or dest.stat().st_size == 0:
            download_jobs.append((b["imgUrl"], dest))

    print(f"  Downloading {len(download_jobs)} Isaac boss sprites...")

    def dl_boss(job):
        u, dest = job
        data = fetch_bytes(u)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        # Keep crisp native pixel art PNG (cap very giant sprites at 256px max dim via NEAREST if needed)
        if max(im.size) > 320:
            im.thumbnail((320, 320), Image.Resampling.NEAREST)
        im.save(dest, format="PNG", optimize=True)
        return dest.name

    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(dl_boss, j) for j in download_jobs]
        for f in concurrent.futures.as_completed(futs):
            try:
                f.result()
            except Exception as e:
                failed += 1
                print("  WARN boss sprite fail:", e)

    clean_bosses = []
    for b in bosses:
        if (ROOT / b["img"]).exists() and (ROOT / b["img"]).stat().st_size > 0:
            b.pop("imgUrl", None)
            b.pop("wikiTitle", None)
            clean_bosses.append(b)

    (DATA_DIR / "isaac_bosses.json").write_text(json.dumps(clean_bosses, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  Saved {len(clean_bosses)} Isaac bosses (failed: {failed}).")
    return clean_bosses


def strip_sts_tags(text: str) -> str:
    if not text:
        return ""
    # Replace energy icons / formatting tags cleanly
    s = re.sub(r"\[energy:(\d+)\]", lambda m: f"{m.group(1)} Energy", text)
    s = re.sub(r"\[star:(\d+)\]", lambda m: f"{m.group(1)} Star" + ("s" if m.group(1) != "1" else ""), s)
    s = re.sub(r"\[/?[a-z_]+(?::[^\]]+)?\]", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_sts2_relics() -> list[dict]:
    print("[3/5] Fetching Slay the Spire 2 Relics from spire-codex.com ...")
    raw = json.loads(fetch_bytes(f"{CODEX_BASE}/api/relics"))
    relics = []
    download_jobs = []

    for r in raw:
        img_url = r.get("image_url")
        if not img_url:
            continue
        rid = r["id"].lower()
        rarity = r.get("rarity_key") or (r.get("rarity") or "").replace(" Relic", "").strip() or "Special"
        # Normalize single edge case "Relic" -> "Special"
        if rarity == "Relic":
            rarity = "Special"
        desc_rich = r.get("description") or ""
        desc_plain = strip_sts_tags(desc_rich)
        if not desc_plain:
            continue
        flavor = strip_sts_tags(r.get("flavor") or "")
        if "will be revealed in the future" in flavor.lower():
            flavor = ""

        out_rel = f"assets/sts2/relics/{rid}.webp"
        out_abs = ROOT / out_rel
        full_url = img_url if img_url.startswith("http") else CODEX_BASE + img_url

        relics.append({
            "id": rid,
            "name": r["name"],
            "rarity": rarity,
            "pool": r.get("pool") or "shared",
            "desc": desc_rich,
            "plain": desc_plain,
            "flavor": flavor,
            "img": out_rel,
        })
        if not out_abs.exists() or out_abs.stat().st_size == 0:
            download_jobs.append((full_url, out_abs))

    print(f"  Parsed {len(relics)} STS2 relics. Downloading {len(download_jobs)} sprites...")

    def dl_relic(job):
        u, dest = job
        data = fetch_bytes(u)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        if max(im.size) > 192:
            im.thumbnail((192, 192), Image.Resampling.LANCZOS)
        im.save(dest, format="WEBP", quality=88, method=4)
        return dest.name

    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(dl_relic, j) for j in download_jobs]
        for idx, f in enumerate(concurrent.futures.as_completed(futs), 1):
            try:
                f.result()
            except Exception as e:
                failed += 1
                print("  WARN relic sprite fail:", e)
            if idx % 100 == 0 or idx == len(futs):
                print(f"    STS2 relics downloaded: {idx}/{len(futs)}")

    relics = [r for r in relics if (ROOT / r["img"]).exists() and (ROOT / r["img"]).stat().st_size > 0]
    (DATA_DIR / "sts2_relics.json").write_text(json.dumps(relics, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  Saved {len(relics)} STS2 relics (failed: {failed}).")
    return relics


def build_sts2_cards() -> list[dict]:
    print("[4/5] Fetching Slay the Spire 2 Cards from spire-codex.com ...")
    raw = json.loads(fetch_bytes(f"{CODEX_BASE}/api/cards"))
    cards = []
    download_jobs = []

    for c in raw:
        img_url = c.get("image_url")
        if not img_url:
            continue
        cid = c["id"].lower()
        desc_rich = c.get("description") or ""
        desc_plain = strip_sts_tags(desc_rich)
        upg_rich = c.get("upgrade_description") or ""
        upg_plain = strip_sts_tags(upg_rich)

        out_rel = f"assets/sts2/cards/{cid}.webp"
        out_abs = ROOT / out_rel
        full_port_url = img_url if img_url.startswith("http") else CODEX_BASE + img_url

        cards.append({
            "id": cid,
            "name": c["name"],
            "color": (c.get("color") or "colorless").lower(),
            "type": c.get("type_key") or c.get("type") or "Skill",
            "rarity": c.get("rarity_key") or c.get("rarity") or "Common",
            "cost": c.get("cost"),
            "isX": bool(c.get("is_x_cost")),
            "starCost": c.get("star_cost"),
            "isXStar": bool(c.get("is_x_star_cost")),
            "keywords": c.get("keywords_key") or c.get("keywords") or [],
            "desc": desc_rich,
            "plain": desc_plain,
            "upgDesc": upg_rich,
            "upgPlain": upg_plain,
            "portrait": out_rel,
            "fullCard": c.get("image_url_card") or None,
        })
        if not out_abs.exists() or out_abs.stat().st_size == 0:
            download_jobs.append((full_port_url, out_abs))

    print(f"  Parsed {len(cards)} STS2 cards. Downloading & optimizing {len(download_jobs)} card portraits...")

    def dl_card(job):
        u, dest = job
        data = fetch_bytes(u)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        # Resize crisp 380x289 (native 1000x760 aspect ratio!) to keep bundle fast & compact
        if im.width > 380:
            new_h = round(im.height * (380 / im.width))
            im = im.resize((380, new_h), Image.Resampling.LANCZOS)
        im.save(dest, format="WEBP", quality=84, method=4)
        return dest.name

    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(dl_card, j) for j in download_jobs]
        for idx, f in enumerate(concurrent.futures.as_completed(futs), 1):
            try:
                f.result()
            except Exception as e:
                failed += 1
                print("  WARN card portrait fail:", e)
            if idx % 150 == 0 or idx == len(futs):
                print(f"    STS2 card portraits downloaded: {idx}/{len(futs)}")

    cards = [c for c in cards if (ROOT / c["portrait"]).exists() and (ROOT / c["portrait"]).stat().st_size > 0]
    (DATA_DIR / "sts2_cards.json").write_text(json.dumps(cards, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  Saved {len(cards)} STS2 cards (failed: {failed}).")
    return cards


def build_sts2_frames() -> int:
    print("[5/5] Fetching real blank STS2 Card Frames, Borders, Banners, Plaques & Energy Orbs ...")
    browse = json.loads(fetch_bytes(f"{CODEX_BASE}/api/images/game/v0.107.1/card-frames/browse?offset=0&limit=150"))
    imgs = browse.get("images", [])
    download_jobs = []
    for it in imgs:
        fname = it.get("filename") or it.get("name")
        if not fname or fname.startswith("ancient_flame_"):
            continue
        url = it.get("url") or f"{CODEX_CDN}/game/v0.107.1/card-frames/{fname}"
        dest = STS2_FRAME_DIR / fname
        if not dest.exists() or dest.stat().st_size == 0:
            download_jobs.append((url, dest))

    print(f"  Downloading {len(download_jobs)} STS2 card-frame UI assets...")

    def dl_frame(job):
        u, dest = job
        data = fetch_bytes(u)
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        # Keep crisp 65% scale of 598x844 (~389x549) so every card renders super sharp & fast
        if im.width > 420:
            scale = 420 / im.width
            im = im.resize((420, round(im.height * scale)), Image.Resampling.LANCZOS)
        im.save(dest, format="WEBP", quality=88, method=4)
        return dest.name

    failed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(dl_frame, j) for j in download_jobs]
        for f in concurrent.futures.as_completed(futs):
            try:
                f.result()
            except Exception as e:
                failed += 1
                print("  WARN frame fail:", e)

    count = len(list(STS2_FRAME_DIR.glob("*.webp")))
    print(f"  Saved {count} STS2 card-frame UI assets (failed: {failed}).")
    return count


def main():
    t0 = time.time()
    items = build_isaac_items()
    bosses = build_isaac_bosses()
    relics = build_sts2_relics()
    cards = build_sts2_cards()
    frames = build_sts2_frames()

    total_bytes = sum(p.stat().st_size for p in ASSETS_DIR.rglob("*") if p.is_file())
    data_bytes = sum(p.stat().st_size for p in DATA_DIR.rglob("*.json") if p.is_file())
    print("\n================ ASSET BUILD SUMMARY ================")
    print(f"  Isaac Items:    {len(items)}")
    print(f"  Isaac Bosses:   {len(bosses)}")
    print(f"  STS2 Relics:    {len(relics)}")
    print(f"  STS2 Cards:     {len(cards)}")
    print(f"  STS2 UI Frames: {frames}")
    print(f"  Assets size:    {total_bytes / 1024 / 1024:.2f} MB")
    print(f"  Data JSON size: {data_bytes / 1024:.1f} KB")
    print(f"  Elapsed:        {time.time() - t0:.1f}s")
    print("=====================================================")


if __name__ == "__main__":
    main()
