"""Run: serve web/ (with brand/ at /brand/) on :8765, then python3 tests/web/e2e_personas.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Personas and the knowledge graph against web/mock.js: "View as" on home and in the reader
(remembered, sets the think-language from home), only gap terms marked, the note card (domain,
analogy pill, "New to you", Margo), "Knew this" / "This is new" saved per persona and re-marking at
once, "<name>'s map" with moved dots, and hints from the persona's gaps.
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


def marked(page):
    return page.evaluate("[...document.querySelectorAll('#passage-body .term')].map(e => e.textContent.trim().toLowerCase())")


def selected_persona(page, where):
    return page.evaluate(f"document.querySelector('{where} input:checked')?.value")


def arrow_to_meena(page, where):
    """Keyboard: from Asha, ArrowRight twice must reach Meena with focus (and a ring) kept."""
    page.focus(f"{where} input[value=asha]")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(300)
    return page.evaluate(f"""(() => {{
      const a = document.activeElement;
      const label = a && a.closest('{where} .segment');
      const ring = label && getComputedStyle(label).outlineStyle !== 'none';
      return {{ value: a && a.value, inGroup: Boolean(label), ring }};
    }})()""")


def ask(page, text):
    page.click("#mic-btn")
    page.keyboard.insert_text(text)
    page.wait_for_selector('#answer-panel[data-state="answer"]', timeout=6000)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "?mock=1")
    page.wait_for_selector("#start-btn:not([disabled])")
    page.wait_for_selector("#view-as-home .segment")
    check("View as on home offers 3 personas", page.locator("#view-as-home .segment").count() == 3)
    check("default persona is Asha", selected_persona(page, "#view-as-home") == "asha")
    r = arrow_to_meena(page, "#view-as-home")
    check(f"home: ArrowRight twice reaches Meena with focus and ring ({r})", r == {"value": "meena", "inGroup": True, "ring": True})
    check("home: Meena selected by keyboard", selected_persona(page, "#view-as-home") == "meena")

    # Picking Ravi on home sets the think-language to Telugu; remembered after reload
    page.locator("#view-as-home .segment", has_text="Ravi").click()
    check("Ravi sets think-language Telugu", page.evaluate("document.querySelector('#think-lang input:checked').value") == "te")
    page.reload()
    page.wait_for_selector("#view-as-home .segment")
    check("persona remembered after reload", selected_persona(page, "#view-as-home") == "ravi")
    page.locator("#view-as-home .segment", has_text="Asha").click()
    page.locator("#think-lang .chip", has_text="हिन्दी").click()

    page.click("#start-btn")
    page.wait_for_selector(".sentence.current")
    m = marked(page)
    check(f"Asha: only gaps marked ({sorted(set(m))})", "repo rate" in m and "rbi" not in m and "inflation" not in m)
    check("hard terms that aren't gaps stay plain text", page.locator("#passage-body .hard:not(.term)").count() >= 2)
    check("View as also in the reader", selected_persona(page, "#view-as-reader") == "asha")
    r = arrow_to_meena(page, "#view-as-reader")
    check(f"reader: ArrowRight twice reaches Meena with focus and ring ({r})", r == {"value": "meena", "inGroup": True, "ring": True})
    page.wait_for_selector("#map-panel .map-summary-name:has-text(\"Meena's map\")")
    page.locator("#view-as-reader .segment", has_text="Asha").click()
    page.wait_for_selector("#map-panel .map-summary-name:has-text(\"Asha's map\")")
    check("hint chip offers a gap term", page.locator("#passage-body .hint-chip .hint-chip-yes").count() == 1)

    # Note card
    page.click('.sentence[data-index="2"]')
    ask(page, "repo rate kya hai")
    check("note card: teal domain label", page.inner_text(".note-domain") == "Monetary policy")
    check("note card: Analogy · cricket", page.inner_text(".analogy-pill") == "Analogy · cricket")
    check("note card: New to you", "New to you" in page.inner_text(".note-familiarity"))
    check("note card: Background panel", page.locator(".note-background .part-meaning").count() == 1)
    check("note card: What the speaker is saying", "what the speaker is saying" in page.inner_text(".note-speaker").lower())
    check("Margo happy when the answer lands", page.locator("#answer-panel img.margo-happy").count() == 1)
    check("active term gets accent-wash", page.locator("#passage-body .term-active").count() >= 1)
    check("explain request carried the persona", page.evaluate("globalThis.__glossMockLast.body.persona") == "asha")
    page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/21-note-card-persona.png"))

    term = page.evaluate("document.querySelector('#answer-panel .answer-term').firstChild.textContent.trim()")
    labels = page.evaluate("[...document.querySelectorAll('#answer-panel .note-mark')].map(b => b.getAttribute('aria-label'))")
    check(f"note marks are named after the term ({labels})", labels == [f"Knew this: {term}", f"This is new: {term}"])
    # Knew this: unmarks at once, map shows it moved, saved for Asha
    page.click("text=Knew this")
    check("Knew this pressed", page.get_attribute(".note-mark >> nth=0", "aria-pressed") == "true")
    check("card's 'New to you' line follows Knew this", "refresher" in page.inner_text(".note-familiarity"))
    check("repo rate no longer marked", "repo rate" not in marked(page))
    check("Asha's map shows a moved dot", "Asha's map" in page.inner_text("#map-panel .map-summary-name") and not page.evaluate("document.querySelector('#map-panel').open") and page.locator("#map-panel .map-dots .dot-moved").count() == 1)
    page.click("text=Got it, continue")
    check("active term cleared on resume", page.locator("#passage-body .term-active").count() == 0)

    # Switch to Meena in the reader: her own gaps, place kept
    page.click('.sentence[data-index="5"]')
    page.locator("#view-as-reader .segment", has_text="Meena").click()
    page.wait_for_selector("#map-panel .map-summary-name:has-text(\"Meena's map\")")
    check("place kept when switching persona", page.get_attribute(".sentence.current", "data-index") == "5")
    m = marked(page)
    check(f"Meena: repo rate is a gap, EMI known ({sorted(set(m))})", "repo rate" in m and "emi" not in m)

    # This is new on a term Meena knows (EMI): marked at once
    page.click('.sentence[data-index="3"]')
    ask(page, "EMI kya hai")
    page.click("text=This is new")
    check("This is new marks EMI", "emi" in marked(page))

    # Back to Asha: her Knew this is still saved
    page.locator("#view-as-reader .segment", has_text="Asha").click()
    page.wait_for_selector("#map-panel .map-summary-name:has-text(\"Asha's map\")")
    check("Asha's 'Knew this' persisted", "repo rate" not in marked(page))
    page.click("#map-panel summary")  # "Your map" is closed by default; open it for the screenshot
    page.screenshot(path=os.path.join(os.path.dirname(__file__), "../../docs/streams/v-web-shots/22-map-persona.png"))

    # Thinking state shows Margo thinking
    ctx2 = browser.new_context(viewport={"width": 1440, "height": 900})
    p2 = ctx2.new_page()
    p2.goto(BASE + "?mock=1&slow=1")
    p2.wait_for_selector("#start-btn:not([disabled])")
    p2.click("#start-btn")
    p2.wait_for_selector(".sentence.current")
    p2.click("#mic-btn")
    p2.keyboard.insert_text("repo rate kya hai")
    p2.wait_for_selector('#answer-panel[data-state="thinking"]', timeout=4000)
    check("Margo thinks while waiting", p2.locator("#answer-panel img.margo-think").count() == 1)
    ctx2.close()

    print("page errors:", errors or "none")
    browser.close()
    sys.exit(1 if failures else 0)
