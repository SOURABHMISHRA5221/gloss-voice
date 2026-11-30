"""Run against a running app (e.g. `docker compose up`), then python3 tests/web/e2e_landing_map.py
(needs Playwright + Google Chrome; GLOSS_ORIGIN defaults to http://localhost:8000).

"Your knowledge map" (web/landing-map.js/.css) with the live API, mounted in a same-origin test page:
verbatim caption, live graph, View as keyboard focus, different marks per reader, Knew this (page
only), labelled SVG and text list, contrast / 44px targets / overflow at 390/768/1440 in light and
dark, and the static fallback when the API fails.
"""
import os
import sys
import tempfile

from playwright.sync_api import sync_playwright

ORIGIN = os.environ.get("GLOSS_ORIGIN", "http://localhost:8000")
OUT = os.path.join(tempfile.gettempdir(), "gloss-km")
failures = 0
HARNESS = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<script src="/theme-init.js"></script><link rel="stylesheet" href="/landing-map.css">
<style>@font-face{font-family:"Schibsted Grotesk";src:url(/brand/fonts/schibsted-grotesk-latin-v1.woff2) format("woff2");font-weight:400 800}
@font-face{font-family:"Source Serif 4";src:url(/brand/fonts/source-serif-4-latin-v1.woff2) format("woff2");font-weight:400 600}
body{margin:0}</style></head><body><main><section id="knowledge-map"></section></main>
<script type="module" src="/landing-map.js"></script></body></html>"""

CONTRAST = r"""(() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255 }; };
  const out = []; const root = document.getElementById('knowledge-map');
  for (const el of root.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(); if (!r.width || el.closest('.km-sr') || el.closest('details:not([open]) .km-list')) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el); let fg = parse(s.color);
    if (el instanceof SVGElement) fg = parse(s.fill);
    const size = parseFloat(s.fontSize); const large = size >= 24 || (parseInt(s.fontWeight) >= 700 && size >= 18.66);
    const v = ratio(fg, bgOf(el)); if (v < (large ? 3 : 4.5)) out.push([el.tagName, el.textContent.trim().slice(0, 24), +v.toFixed(2)]);
  }
  for (const c of root.querySelectorAll('.km-dot')) { const s = getComputedStyle(c); const stroke = parse(s.stroke); const v = ratio(stroke, bgOf(root.querySelector('.km-map'))); if (v < 3) { out.push(['dot', c.getAttribute('class'), +v.toFixed(2)]); break; } }
  const small = [...root.querySelectorAll('button, summary, label.km-segment')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44); }).map((e) => e.textContent.trim().slice(0, 20) + ' ' + Math.round(e.getBoundingClientRect().height));
  return { contrast: out, small, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
})()"""


def check(name, ok):
    global failures
    failures += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name)


def open_page(browser, width, theme="light", fail_api=False):
    ctx = browser.new_context(viewport={"width": width, "height": 900})
    if theme == "dark":
        ctx.add_init_script("localStorage.setItem('gloss.theme.v1', JSON.stringify('dark'))")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.route(f"{ORIGIN}/km-test.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HARNESS))
    if fail_api:
        page.route(f"{ORIGIN}/api/graph", lambda r: r.fulfill(status=500, body="{}"))
    page.goto(f"{ORIGIN}/km-test.html")
    page.wait_for_selector(".km-svg")
    page.wait_for_timeout(300)
    return ctx, page, errs


def marked(page):
    return page.evaluate("[...document.querySelectorAll('.km-term')].map(e => e.textContent.toLowerCase())")


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    ctx, page, errs = open_page(b, 1440)
    check("caption verbatim", page.inner_text(".km-caption") == "Gloss keeps a map of what you know. It marks only your gaps, and explains them through your world.")
    dots = page.locator(".km-dot").count()
    check(f"graph drawn live ({dots} dots, {page.locator('.km-edges line').count()} lines)", dots >= 40)
    print("  sentence:", page.inner_text(".km-line")[:160])
    m_asha = marked(page)
    page.focus(".km-segment input[value=asha]")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    m_ravi = marked(page)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    m_meena = marked(page)
    active = page.evaluate("document.activeElement && document.activeElement.value")
    check(f"arrows keep focus and reach Meena ({active})", active == "meena")
    print("  marks:", m_asha, "|", m_ravi, "|", m_meena)
    check("the three readers' marks differ in the line", len({tuple(m_asha), tuple(m_ravi), tuple(m_meena)}) == 3)
    names = page.evaluate("""[...document.querySelectorAll('.km-knew li')].map(li => [
      li.querySelector('.km-knew-term').textContent.trim(), li.querySelector('.km-knew-btn').getAttribute('aria-label')])""")
    check(f"each Knew this is named after its term ({names})",
          names and all(label == f"Knew this: {term}" for term, label in names) and len({label for _, label in names}) == len(names))
    gaps_before = page.locator(".km-dot-gap").count()
    buttons_before = page.locator(".km-knew-btn").count()
    page.locator(".km-knew-btn").first.focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(150)
    check(f"Knew this fills a dot ({gaps_before} -> {page.locator('.km-dot-gap').count()})", page.locator(".km-dot-gap").count() == gaps_before - 1)
    focused = page.evaluate("document.activeElement.className")
    expect = "km-knew-btn" if buttons_before > 1 else "km-status"
    check(f"focus moves on after Knew this ({focused})", focused == expect)
    while page.locator(".km-knew-btn").count():
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
    check("after the last Knew this, focus is on the status line", page.evaluate("document.activeElement.className") == "km-status")
    check("Knew this left the app's marks alone", page.evaluate("localStorage.getItem('gloss.marks.v1')") is None)
    check("svg labelled", "knowledge map" in page.evaluate("document.querySelector('.km-svg title').textContent"))
    page.click(".km-details summary")
    check("text list lists concepts by topic", page.locator(".km-list li").count() == dots)
    page.screenshot(path=f"{OUT}-1440-light.png", full_page=True)
    print("  1440 light:", page.evaluate(CONTRAST), "errors:", errs or "none")
    ctx.close()
    for width, theme in ((768, "light"), (390, "light"), (1440, "dark"), (390, "dark")):
        ctx, page, errs = open_page(b, width, theme)
        page.click(".km-details summary")
        r = page.evaluate(CONTRAST)
        check(f"{width} {theme}: no contrast, target or overflow issues {r}", not r["contrast"] and not r["small"] and not r["overflow"] and not errs)
        page.screenshot(path=f"{OUT}-{width}-{theme}.png", full_page=True)
        ctx.close()
    ctx, page, errs = open_page(b, 1024)
    px = page.evaluate("(() => { const t = document.querySelector('.km-domain'); const s = document.querySelector('.km-svg'); return parseFloat(getComputedStyle(t).fontSize) * s.clientWidth / 640; })()")
    check(f"1024: topic labels render at least 11.5px ({px:.1f}px)", px >= 11.5)
    ctx.close()
    ctx, page, errs = open_page(b, 1440, fail_api=True)
    check("static fallback when the API fails", page.locator(".km-note").count() == 1 and page.locator(".km-dot").count() > 3)
    ctx.close()
    b.close()
    sys.exit(1 if failures else 0)
