"""Run: serve web/ (with brand/ at /brand/) on :8765, then python3 tests/web/e2e_theme.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Gloss brand themes: light by default even when the OS is dark; dark only through the header
toggle; the choice is remembered across reloads; brand fonts load.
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


def theme(page):
    return page.evaluate("document.documentElement.dataset.theme || 'light'")


def paper(page):
    return page.evaluate("getComputedStyle(document.body).backgroundColor")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 860}, color_scheme="dark")
    page = ctx.new_page()
    page.goto(BASE + "?mock=1")
    page.wait_for_selector("#start-btn:not([disabled])")
    check("OS dark alone keeps the light theme", theme(page) == "light" and paper(page) == "rgb(255, 255, 255)")
    check("toggle starts unpressed", page.get_attribute("#theme-btn", "aria-pressed") == "false")

    page.click("#theme-btn")
    check("toggle switches to dark", theme(page) == "dark" and paper(page) == "rgb(18, 18, 18)")
    check("toggle shows pressed", page.get_attribute("#theme-btn", "aria-pressed") == "true")
    page.reload()
    page.wait_for_selector("#start-btn:not([disabled])")
    check("dark remembered after reload", theme(page) == "dark")
    page.click("#theme-btn")
    check("toggle back to light", theme(page) == "light" and paper(page) == "rgb(255, 255, 255)")

    fonts = page.evaluate("document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/\"/g, '')))")
    check("Schibsted Grotesk loaded", "Schibsted Grotesk" in fonts)
    check("Source Serif 4 loaded", "Source Serif 4" in fonts)
    check("mascot is the logo", page.get_attribute(".wordmark img", "src") == "/brand/gloss-mascot.svg")
    ctx.close()
    browser.close()
    sys.exit(1 if failures else 0)
