"""Fill the What's next / Learn more cache before the demo, and count the searches it spends.

    python tools/prewarm.py https://<service-url>          # or http://localhost:8000
    python tools/prewarm.py <url> --youtube-budget 25 --web-budget 100

It calls the app's own routes (so the cache that fills is the server's): /api/next for every
sample x persona in that persona's language, then /api/learn-more for each persona's gap terms,
until a budget is spent. Requests are paced under the per-IP limit of 20/min. The cache lives in
memory per Cloud Run instance, so run it shortly before recording, and again after a redeploy.
It sends only sample ids, persona ids and the lessons' own hard terms. Standard library only.
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PACE_S = 3.2  # 20 requests/min per IP, with a margin
TIMEOUT_S = 40


def get(base: str, path: str, params: dict[str, str] | None = None) -> tuple[object, dict[str, int]]:
    url = f"{base}{path}" + (f"?{urllib.parse.urlencode(params)}" if params else "")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "gloss-prewarm"}), timeout=TIMEOUT_S) as resp:
        body = json.loads(resp.read().decode("utf-8"))
        spent = dict(part.split("=") for part in (resp.headers.get("X-Searches") or "youtube=0,web=0").split(","))
    return body, {k: int(v) for k, v in spent.items()}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("base", nargs="?", default="http://localhost:8000")
    parser.add_argument("--youtube-budget", type=int, default=30, help="most fresh YouTube searches to spend (cap is 40/day)")
    parser.add_argument("--web-budget", type=int, default=120, help="most fresh Tavily searches to spend (cap is 150/day)")
    args = parser.parse_args()
    base = args.base.rstrip("/")

    health, _ = get(base, "/api/health")
    if not (health.get("youtube") or health.get("web_search")):
        print("Neither YOUTUBE_API_KEY nor TAVILY_API_KEY is set on that server: nothing to warm.")
        return 1
    samples, _ = get(base, "/api/samples")
    personas, _ = get(base, "/api/personas")
    spent = {"youtube": 0, "web": 0}
    calls = 0

    def within_budget() -> bool:
        return spent["youtube"] < args.youtube_budget and spent["web"] < args.web_budget

    def call(path: str, params: dict[str, str]) -> dict:
        nonlocal calls
        time.sleep(PACE_S if calls else 0)
        calls += 1
        try:
            body, cost = get(base, path, params)
        except urllib.error.HTTPError as exc:
            print(f"  {path} {params}: HTTP {exc.code}")
            return {}
        for key in spent:
            spent[key] += cost.get(key, 0)
        return body

    print(f"Warming {base}: {len(samples)} samples x {len(personas)} personas "
          f"(budget youtube {args.youtube_budget}, web {args.web_budget})")
    gaps: list[tuple[str, str, str]] = []
    for sample in samples:
        for persona in personas:
            if not within_budget():
                break
            body = call("/api/next", {"sample": sample["id"], "persona": persona["id"], "lang": persona["think_lang"]})
            print(f"  next {sample['id']:28} {persona['id']:6} {len(body.get('items', []))} picks "
                  f"for {', '.join(body.get('terms', []))}   [spent youtube {spent['youtube']}, web {spent['web']}]")
            annotated, _ = get(base, f"/api/samples/{sample['id']}", {"persona": persona["id"]})
            for section in annotated.get("sections", []):
                gaps += [(term, persona["think_lang"], persona["id"]) for term in section.get("gaps", [])]

    seen: set[tuple[str, str]] = set()
    for term, lang, persona in gaps:
        if (term.lower(), lang) in seen:
            continue
        seen.add((term.lower(), lang))
        if not within_budget():
            print("  budget reached; stopping learn-more warm-up")
            break
        body = call("/api/learn-more", {"term": term, "lang": lang, "persona": persona})
        print(f"  learn-more {term:28} {lang} {len(body.get('items', []))} links   "
              f"[spent youtube {spent['youtube']}, web {spent['web']}]")

    print(f"Done: {calls} requests; fresh searches spent: YouTube {spent['youtube']}, Tavily {spent['web']}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
