"""Run: python3 -m http.server 8765 --directory web, then python3 tests/web/e2e_telugu.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Telugu: the chip exists; with no Telugu voice on the device the answer shows as text with
"No Telugu voice on this device" and nothing is spoken in a wrong voice; with a te-IN voice it
speaks; dictated "sare" resumes. Speech output is faked with a controllable voice list.
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("GLOSS_URL", "http://127.0.0.1:8765/")


def fake_tts(voices):
    return """
(() => {
  const voices = %s;
  const fake = {
    calls: [],
    speak(u) { this.calls.push(u.lang); this.cur = u; this.t = setTimeout(() => u.onend && u.onend(), 300); },
    cancel() { clearTimeout(this.t); const u = this.cur; this.cur = null; u && u.onerror && u.onerror({ error: "canceled" }); },
    getVoices() { return voices; },
    addEventListener() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
})();
""" % voices


NO_TELUGU = '[{lang: "en-IN", name: "Google English"}, {lang: "hi-IN", name: "Google Hindi"}]'
WITH_TELUGU = '[{lang: "en-IN", name: "Google English"}, {lang: "te-IN", name: "Telugu"}]'
failures = 0


def check(name, ok):
    global failures
    failures += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name)


def ask_in_telugu(page):
    page.goto(BASE + "?mock=1")
    page.wait_for_selector("#start-btn:not([disabled])")
    page.locator("#think-lang .chip", has_text="తెలుగు").click()
    page.locator("#explain-mode .chip", has_text="My language").click()
    page.click("#start-btn")
    page.wait_for_selector(".sentence.current")
    page.click('.sentence[data-index="2"]')
    page.click("#mic-btn")  # app mode: focuses the question box
    page.keyboard.insert_text("repo rate ante enti?")
    page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=5000)
    page.wait_for_timeout(200)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)

    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(fake_tts(NO_TELUGU))
    page = ctx.new_page()
    page.goto(BASE + "?mock=1")
    page.wait_for_selector(".chip")
    check("తెలుగు chip in think-language choices", page.locator("#think-lang .chip", has_text="తెలుగు").count() == 1)
    ask_in_telugu(page)
    note = page.locator(".no-voice-note")
    check("no Telugu voice -> note shown", note.count() == 1 and "No Telugu voice on this device" in note.inner_text())
    check("answer still shown as text", page.locator(".part-meaning .part-text").count() == 1)
    check("nothing spoken in a wrong voice", page.evaluate("speechSynthesis.calls.filter(l => l === 'te-IN').length") == 0)
    page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/18-telugu-no-voice.png"))
    page.keyboard.insert_text("sare")
    page.wait_for_selector('#answer-panel[data-state="idle"]', timeout=4000)
    check("dictated 'sare' resumes", True)
    ctx.close()

    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(fake_tts(WITH_TELUGU))
    page = ctx.new_page()
    ask_in_telugu(page)
    check("te-IN voice present -> no note", page.locator(".no-voice-note").count() == 0)
    calls = page.evaluate("speechSynthesis.calls")
    check("answer spoken with te-IN", "te-IN" in calls)
    ctx.close()

    browser.close()
    sys.exit(1 if failures else 0)
