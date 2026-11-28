"""Run: python3 -m http.server 8765 --directory web, then python3 tests/web/e2e_busy.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Public deploy limits: 429 rate_limited and 503 daily_cap show a calm "busy" message in the answer
area (never "Something went wrong"), for questions and rechecks, and reading carries on.
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("GLOSS_URL", "http://127.0.0.1:8765/")
failures = 0


def check(name, ok):
    global failures
    failures += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    for flag, code in (("busy", "rate_limited"), ("cap", "daily_cap")):
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(f"{BASE}?mock=1&{flag}=1")
        page.wait_for_selector(".sample-card")
        page.wait_for_selector("#start-btn:not([disabled])")
        page.click("#start-btn")
        page.wait_for_selector(".sentence.current")

        page.fill("#ask-input", "repo rate kya hai")
        page.press("#ask-input", "Enter")
        page.wait_for_selector('#answer-panel[data-state="busy"]', timeout=5000)
        text = page.inner_text("#answer-panel")
        check(f"{code}: question shows the busy message", "Gloss is busy right now" in text)
        check(f"{code}: never 'Something went wrong'", "Something went wrong" not in text)
        if flag == "busy":
            page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/17-busy.png"))
        page.click("text=Back to reading")
        page.wait_for_selector('#answer-panel[data-state="idle"]')
        page.click("#next-btn")
        check(f"{code}: reading carries on", page.get_attribute(".sentence.current", "data-index") == "1")

        page.click('.sentence[data-index="3"]')
        page.click("#next-btn")
        page.wait_for_selector("#recheck-input")
        page.fill("#recheck-input", "repo rate badhne se EMI badhti hai")
        page.click("#answer-panel button[type=submit]")
        page.wait_for_selector('#answer-panel[data-state="busy"]', timeout=5000)
        check(f"{code}: recheck shows the busy message", "Gloss is busy right now" in page.inner_text("#answer-panel"))
        page.click("text=Back to reading")
        check(f"{code}: recheck busy -> continues into the next section", page.get_attribute(".sentence.current", "data-index") == "4")
        page.close()
    browser.close()
    sys.exit(1 if failures else 0)
