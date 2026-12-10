#!/usr/bin/env python3
"""치지직 다시보기 목록에서 멤버별 방송 기록을 모아 data/broadcasts.json 을 만든다.

  python scripts/collect.py          # 새로 올라온 다시보기만 이어 받기
  python scripts/collect.py --full   # 처음부터 끝 페이지까지 전부 훑기

치지직 공개 API(service/v1/channels/{id}/videos)는 로그인 없이 조회할 수 있고,
항목마다 publishDateAt(다시보기 공개 시각, ms)와 duration(초)이 들어 있다.
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

API = "https://api.chzzk.naver.com/service/v1/channels/{cid}/videos?page={page}&size=50&paginationType=PAGE"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15"
KST = timezone(timedelta(hours=9))
SLEEP = float(os.environ.get("SLEEP", "0.35"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "broadcasts.json")

MEMBERS = [
    {"id": "gangji", "name": "강지", "gen": "설립자", "unit": "스텔라이브", "color": "#8182b8",
     "chzzk": "b5ed5db484d04faf4d150aedd362f34b"},
    {"id": "yuni", "name": "아야츠노 유니", "gen": "1기", "unit": "에버리스", "color": "#ad97f3",
     "chzzk": "45e71a76e949e16a34764deb962f9d9f"},
    {"id": "huya", "name": "사키하네 후야", "gen": "1기", "unit": "에버리스", "color": "#5c457f",
     "chzzk": "36ddb9bb4f17593b60f1b63cec86611d"},
    {"id": "hina", "name": "시라유키 히나", "gen": "2기", "unit": "유니버스", "color": "#d0a382",
     "chzzk": "b044e3a3b9259246bc92e863e7d3f3b8"},
    {"id": "mashiro", "name": "네네코 마시로", "gen": "2기", "unit": "유니버스", "color": "#540a0a",
     "chzzk": "4515b179f86b67b4981e16190817c580"},
    {"id": "lize", "name": "아카네 리제", "gen": "2기", "unit": "유니버스", "color": "#7d3635",
     "chzzk": "4325b1d5bbc321fad3042306646e2e50"},
    {"id": "tabi", "name": "아라하시 타비", "gen": "2기", "unit": "유니버스", "color": "#a9e5ff",
     "chzzk": "a6c4ddb09cdb160478996007bff35296"},
    {"id": "shibuki", "name": "텐코 시부키", "gen": "3기", "unit": "클리셰", "color": "#d7c6e8",
     "chzzk": "64d76089fba26b180d9c9e48a32600d9"},
    {"id": "rin", "name": "아오쿠모 린", "gen": "3기", "unit": "클리셰", "color": "#4d7dcd",
     "chzzk": "516937b5f85cbf2249ce31b0ad046b0f"},
    {"id": "nana", "name": "하나코 나나", "gen": "3기", "unit": "클리셰", "color": "#ff8ca1",
     "chzzk": "4d812b586ff63f8a2946e64fa860bbf5"},
    {"id": "riko", "name": "유즈하 리코", "gen": "3기", "unit": "클리셰", "color": "#8fe1b0",
     "chzzk": "8fd39bb8de623317de90654718638b10"},
    {"id": "toa", "name": "시즈키 토아", "gen": "4기", "unit": "어비스", "color": "#9347a1",
     "chzzk": "2299fad4bebb504b0978e1ec08b2f7d3"},
    {"id": "rang", "name": "코가네 랑", "gen": "4기", "unit": "어비스", "color": "#ffc14b",
     "chzzk": "c657aa3592260a2b59669a72ec151936"},
    {"id": "hiyori", "name": "하나요 히요리", "gen": "4기", "unit": "어비스", "color": "#f4a5c2",
     "chzzk": "49d2c3cf8f0b2843d934ec15e82bb54c"},
    {"id": "mary", "name": "토키노 메리", "gen": "4기", "unit": "어비스", "color": "#efd379",
     "chzzk": "792acf9ca28b42918710327e14b06b68"},
]


def fetch(url, tries=4):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=25) as res:
                return json.loads(res.read().decode("utf-8"))
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError) as exc:
            last = exc
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"요청 실패: {url} ({last})")


def channel_streams(cid, since_end=None):
    """한 채널의 다시보기를 최신순으로 훑는다. since_end 를 주면 그보다 새것만."""
    found = []
    page = 0
    while page < 400:
        body = fetch(API.format(cid=cid, page=page))
        content = body.get("content") or {}
        rows = content.get("data") or []
        if not rows:
            break
        reached_old = False
        for v in rows:
            if v.get("videoType") != "REPLAY":
                continue
            end = int((v.get("publishDateAt") or 0) / 1000)
            dur = int(v.get("duration") or 0)
            if end <= 0 or dur <= 0:
                continue
            if since_end is not None and end <= since_end:
                reached_old = True
                continue
            found.append({
                "no": v.get("videoNo"),
                "end": end,
                "dur": dur,
                "title": (v.get("videoTitle") or "").strip(),
            })
        page += 1
        if reached_old or page >= int(content.get("totalPages") or 1):
            break
        time.sleep(SLEEP)
    return found


def load_previous():
    if not os.path.exists(OUT):
        return []
    try:
        with open(OUT, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        return []
    members = old.get("members") or []
    streams = []
    for row in old.get("streams") or []:
        try:
            mid = members[int(row[0])]["id"]
            streams.append({"id": mid, "end": int(row[1]), "dur": int(row[2]),
                            "title": row[3] or "", "no": int(row[4])})
        except (IndexError, TypeError, ValueError):
            continue
    return streams


def main():
    full = "--full" in sys.argv
    previous = load_previous()
    by_member = {}
    for s in previous:
        by_member.setdefault(s["id"], {}).setdefault(s["no"], s)

    newest = {mid: max(v["end"] for v in items.values()) for mid, items in by_member.items() if items}

    added = 0
    for m in MEMBERS:
        since = None if full else newest.get(m["id"])
        try:
            fresh = channel_streams(m["chzzk"], since)
        except RuntimeError as exc:
            print(f"[skip] {m['name']}: {exc}", file=sys.stderr)
            continue
        bucket = by_member.setdefault(m["id"], {})
        for s in fresh:
            if s["no"] in bucket:
                continue
            bucket[s["no"]] = s
            added += 1
        print(f"{m['name']:<10} 새 기록 {len(fresh):>3}건 / 누적 {len(bucket):>4}건", file=sys.stderr)
        time.sleep(SLEEP)

    index = {m["id"]: i for i, m in enumerate(MEMBERS)}
    rows = []
    for mid, items in by_member.items():
        if mid not in index:
            continue
        for s in items.values():
            rows.append([index[mid], s["end"], s["dur"], s["title"], s["no"]])
    rows.sort(key=lambda r: r[1])

    latest = rows[-1][1] if rows else 0
    data = {
        "updated": datetime.fromtimestamp(latest, KST).strftime("%Y-%m-%dT%H:%M") if latest else "",
        "members": [
            {"id": m["id"], "name": m["name"], "gen": m["gen"], "unit": m["unit"],
             "color": m["color"], "chzzk": m["chzzk"]}
            for m in MEMBERS
        ],
        "streams": rows,
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    before = ""
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            before = f.read()
    if text == before:
        print("변경 없음")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"총 {len(rows)}건 (새로 {added}건) → {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
