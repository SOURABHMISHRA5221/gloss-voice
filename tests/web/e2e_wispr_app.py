"""Run: python3 -m http.server 8765 --directory web, then python3 tests/web/e2e_wispr_app.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Wispr Flow app mode (the default voice input): the mic button and Space focus the question or
recheck box and pause playback; text that lands there (as Wispr Flow pastes it) is sent by the real
autosend.js after 1.5 s; resume, simpler and skip work when dictated; the mode toggle is remembered.
Speech output is faked so "playback pauses" can be checked headless.
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("GLOSS_URL", "http://127.0.0.1:8765/")

FAKE_TTS = """
(() => {
  // log: every utterance with its fate (speaking | ended | canceled), to catch silenced answers.
  const fake = {
    speaking: false,
    log: [],
    speak(u) {
      const entry = { text: u.text, state: "speaking" };
      this.log.push(entry);
      this.cur = u; this.curEntry = entry; this.speaking = true;
      this.t = setTimeout(() => { entry.state = "ended"; this.speaking = false; u.onend && u.onend(); }, 2500);
    },
    cancel() {
      clearTimeout(this.t); const u = this.cur; this.cur = null; this.speaking = false;
      if (this.curEntry && this.curEntry.state === "speaking") this.curEntry.state = "canceled";
      u && u.onerror && u.onerror({ error: "canceled" });
    },
    getVoices() { return []; },
    addEventListener() {},
  };
  Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
})();
"""

failures = 0


def check(name, ok):
    global failures
    failures += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name)


def selected_label(page):
    return page.evaluate("document.querySelector('#voice-mode').selectedOptions[0]?.textContent")


def option_labels(page):
    return page.evaluate("[...document.querySelector('#voice-mode').options].map(o => o.textContent)")


def active_id(page):
    return page.evaluate("document.activeElement && document.activeElement.id")


def blur(page):
    page.evaluate("document.activeElement && document.activeElement.blur()")


def open_reader(page, query="?mock=1"):
    page.goto(BASE + query)
    page.wait_for_selector('#voice-badge:not([data-engine="checking"])')
    page.wait_for_selector(".sample-card")
    page.click("#start-btn")
    page.wait_for_selector(".sentence.current")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(FAKE_TTS)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    open_reader(page)
    check(f"default label: {selected_label(page)}", selected_label(page) == "Voice: Wispr Flow app")
    check("API engine not offered without wispr:true", "Voice: Wispr Flow" not in option_labels(page))
    check("browser toggle offered", "Voice: browser" in option_labels(page))

    # Read aloud, then Space: focus the question box, pause, no space typed
    page.click('.sentence[data-index="2"]')
    page.click("#play-btn")
    page.wait_for_timeout(300)
    check("reading aloud", page.get_attribute("#play-btn", "aria-pressed") == "true")
    # No blur: Chrome leaves focus on the Read aloud button after the click (reviewer FIX 1).
    check("focus is on the Read aloud button", active_id(page) == "play-btn")
    page.keyboard.press("Space")
    page.wait_for_timeout(100)
    check("Space focuses the question box", active_id(page) == "ask-input")
    check("no space typed into the box", page.input_value("#ask-input") == "")
    check("playback paused", page.get_attribute("#play-btn", "aria-pressed") == "false")
    check("box shows: Hold your Wispr Flow key and ask in any language", page.get_attribute("#ask-input", "placeholder") == "Hold your Wispr Flow key and ask in any language")
    check("hint line: hold your Wispr Flow key", "Hold your Wispr Flow key and ask" in page.inner_text("#mic-help"))
    page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/16-wispr-app-ready.png"))

    # Wispr Flow pastes the transcript when its key is released
    page.keyboard.insert_text("ruko, repo rate kya hai?")
    page.wait_for_selector('#answer-panel[data-state="thinking"]', timeout=3000)
    page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=5000)
    check("dictated question auto-sent -> answer", True)
    check("box cleared after send", page.input_value("#ask-input") == "")
    check("note pinned", page.locator(".note").count() == 1)

    page.keyboard.insert_text("aur simple")
    page.wait_for_selector(".panel-kicker:text('Said more simply')", timeout=5000)
    check("dictated 'aur simple' re-answers", True)

    page.keyboard.insert_text("theek hai")
    page.wait_for_selector('#answer-panel[data-state="idle"]', timeout=4000)
    check("dictated 'theek hai' resumes", True)
    page.wait_for_timeout(200)
    check("reading resumed", page.get_attribute("#play-btn", "aria-pressed") == "true")

    # Reading plays with focus still in the box: Space on the empty box pauses, types nothing
    check("focus still in the box after 'theek hai'", active_id(page) == "ask-input")
    page.keyboard.press("Space")
    page.wait_for_timeout(100)
    check("Space in the empty box pauses reading", page.get_attribute("#play-btn", "aria-pressed") == "false")
    check("Space in the empty box types nothing", page.input_value("#ask-input") == "")

    # Reading plays again; Wispr Flow pastes a question straight in: the answer must be heard
    page.keyboard.insert_text("theek hai")
    page.wait_for_selector('#play-btn[aria-pressed="true"]', timeout=4000)  # autosend fires after 1.5 s
    check("'theek hai' in read mode starts reading", page.input_value("#ask-input") == "")
    page.wait_for_timeout(300)
    check("reading is playing before the question lands", page.evaluate("speechSynthesis.speaking"))
    page.keyboard.insert_text("repo rate kya hai")
    page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=5000)
    page.wait_for_timeout(400)
    answer_states = page.evaluate("speechSynthesis.log.filter(e => e.text.includes('यानी')).map(e => e.state)")
    check(f"answer is spoken while reading was playing ({answer_states[-1:]})", bool(answer_states) and answer_states[-1] != "canceled")
    check("reading stopped for the answer", page.get_attribute("#play-btn", "aria-pressed") == "false")

    # Mic button does the same as Space
    page.click("#play-btn")  # pause
    blur(page)
    page.click("#mic-btn")
    check("mic button focuses the question box", active_id(page) == "ask-input")

    # Recheck: Space focuses the recheck box; dictated answer auto-sends
    page.click('.sentence[data-index="3"]')
    page.click("#next-btn")
    page.wait_for_selector("#recheck-input")
    blur(page)
    page.keyboard.press("Space")
    check("Space focuses the recheck box", active_id(page) == "recheck-input")
    check("no space typed into the recheck box", page.input_value("#recheck-input") == "")
    page.keyboard.insert_text("mehngai badhne par RBI repo rate badhata hai")
    page.wait_for_selector('#answer-panel[data-state="recheck-reply"]', timeout=5000)
    check("dictated recheck auto-sent -> reply", True)
    page.click("text=Continue reading")

    # Next recheck: dictated "skip"
    page.click('.sentence[data-index="6"]')
    page.click("#next-btn")
    page.wait_for_selector("#recheck-input")
    blur(page)
    page.keyboard.press("Space")
    page.keyboard.insert_text("skip")
    page.wait_for_selector('#answer-panel[data-state="idle"]', timeout=4000)
    check("dictated 'skip' closes the recheck", True)

    # Other buttons keep their native Space (keyboard accessibility): Next, a choice, Simpler
    page.click('.sentence[data-index="0"]')
    page.focus("#next-btn")
    page.keyboard.press("Space")
    page.wait_for_timeout(100)
    check("Space on Next moves to the next sentence", page.get_attribute(".sentence.current", "data-index") == "1")
    check("Space on Next keeps focus on Next", active_id(page) == "next-btn")
    page.click('.sentence[data-index="3"]')
    page.click("#mic-btn")
    page.keyboard.insert_text("ye kya hai")
    page.wait_for_selector('#answer-panel[data-state="choices"]', timeout=5000)
    page.locator(".btn.choice").first.focus()
    page.keyboard.press("Space")
    page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=5000)
    check("Space on a choice button picks it", True)
    page.locator("#answer-panel .btn", has_text="Simpler").focus()
    page.keyboard.press("Space")
    page.wait_for_selector(".panel-kicker:text('Said more simply')", timeout=5000)
    check("Space on Simpler re-answers more simply", True)
    check("question box untouched by those presses", page.input_value("#ask-input") == "")

    # Toggle to browser speech; remembered across reload
    page.select_option("#voice-mode", "browser")
    page.wait_for_selector('#voice-badge[data-engine="browser"], #voice-badge[data-engine="text"]')
    page.reload()
    page.wait_for_selector('#voice-badge:not([data-engine="checking"])')
    check(f"choice remembered after reload: {selected_label(page)}", selected_label(page) in ("Voice: browser", "Voice: type"))
    page.select_option("#voice-mode", "wispr-app")
    page.wait_for_selector('#voice-badge[data-engine="wispr-app"]')
    check("toggle back to app mode", selected_label(page) == "Voice: Wispr Flow app")
    page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/01-home-laptop.png"))
    ctx.close()

    # "A mix" for Tamil and Telugu readers: question_lang is the think-language, never "auto"
    for code, chip, question in (("ta", "தமிழ்", "idhu enna?"), ("te", "తెలుగు", "idi enti?")):
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        ctx.add_init_script(FAKE_TTS)
        page = ctx.new_page()
        page.goto(BASE + "?mock=1")
        page.wait_for_selector("#start-btn:not([disabled])")
        page.locator("#think-lang .chip", has_text=chip).click()
        page.locator("#explain-mode .chip", has_text="A mix").click()
        page.click("#start-btn")
        page.wait_for_selector(".sentence.current")
        page.click('.sentence[data-index="3"]')
        page.click("#mic-btn")
        page.keyboard.insert_text(question)
        page.wait_for_selector('#answer-panel[data-state="answer"], #answer-panel[data-state="choices"]', timeout=5000)
        sent = page.evaluate("globalThis.__glossMockLast.body")
        check(f"{code} + mix: question_lang={sent['question_lang']} explain_lang={sent['explain_lang']}",
              sent["question_lang"] == code and sent["explain_lang"] == "mix")
        if page.locator(".btn.choice").count():
            page.locator(".btn.choice").first.click()
            page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=5000)
            check(f"{code} + mix: picked choice re-sent with question_lang={page.evaluate('globalThis.__glossMockLast.body.question_lang')}",
                  page.evaluate("globalThis.__glossMockLast.body.question_lang") == code)
        ctx.close()

    # Server with a Wispr key: API engine offered, default still app mode
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(BASE + "?mock=1&wispr=1")
    page.wait_for_selector('#voice-badge:not([data-engine="checking"])')
    check("API engine offered with wispr:true", "Voice: Wispr Flow" in option_labels(page))
    check("default still app mode", selected_label(page) == "Voice: Wispr Flow app")
    page.select_option("#voice-mode", "wispr")
    page.wait_for_timeout(1500)
    # The static test server has no token route, so the API engine can't start.
    check(f"API engine unavailable -> back to app mode ({selected_label(page)})", selected_label(page) == "Voice: Wispr Flow app")
    ctx.close()
    browser.close()

    print("page errors:", errors or "none")
    sys.exit(1 if failures else 0)
