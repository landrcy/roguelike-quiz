#!/usr/bin/env python3
"""End-to-end Playwright functional + visual verification for Spire & Basement quiz."""

import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/home/antigravity/landrcy/roguelike-quiz")
OUT = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4fb94050-232b-4b60-ae8d-c21d413f9373/scratch")
OUT.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        pass


def check_images_loaded(page, context_label):
    broken = page.evaluate("""() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter(el => {
            const style = getComputedStyle(el);
            return !el.hidden && style.display !== 'none' && el.offsetParent !== null;
        });
        return imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src'));
    }""")
    assert not broken, f"[{context_label}] Broken visible images: {broken}"


def main():
    server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/"

    console_errors = []
    page_errors = []
    failed_same_origin = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on(
                "response",
                lambda r: failed_same_origin.append((r.status, r.url))
                if r.url.startswith(url) and r.status >= 400
                else None,
            )

            page.goto(url, wait_until="networkidle")
            page.wait_for_function("() => window.__quiz && window.__quiz.DATA.isaacItems.length === 720")

            # Verify loaded dataset counts
            counts = page.evaluate("""() => ({
                items: window.__quiz.DATA.isaacItems.length,
                bosses: window.__quiz.DATA.isaacBosses.length,
                relics: window.__quiz.DATA.sts2Relics.length,
                cards: window.__quiz.DATA.sts2Cards.length,
            })""")
            print("Loaded counts:", counts)
            assert counts == {"items": 720, "bosses": 94, "relics": 298, "cards": 592}

            # 1. ISAAC ITEMS — load Brimstone, screenshot unrevealed, answer Name + Effect Bonus, screenshot reveal
            page.evaluate("() => window.__quiz.loadSpecific('Brimstone')")
            page.wait_for_timeout(300)
            assert page.locator("#answerForm").is_visible(), "Answer form should be visible"
            assert not page.locator("#revealCard").is_visible(), "Reveal card must be hidden before answering"
            assert not page.locator("#bonusChipsBlock").is_visible(), "Bonus chips must be hidden in Isaac Items"
            check_images_loaded(page, "Isaac Items unrevealed")
            page.screenshot(path=str(OUT / "rq_01_isaac_items.png"))

            page.fill("#primaryInput", "Brimston")  # Test fuzzy typo tolerance!
            page.fill("#bonusInput", "replaces tears with a piercing blood laser beam")
            page.click("#btnSubmit")
            page.wait_for_timeout(300)
            assert not page.locator("#answerForm").is_visible(), "Answer form must hide after submit"
            assert page.locator("#revealCard").is_visible(), "Reveal card must show after submit"
            verdict1 = page.locator("#revealVerdict").text_content()
            print("Isaac Item (Brimstone fuzzy + effect):", verdict1.strip())
            assert "+150 PTS" in verdict1, f"Expected +150 PTS, got: {verdict1}"
            page.screenshot(path=str(OUT / "rq_02_isaac_reveal.png"))

            # 2. ISAAC BOSSES — load Monstro, answer Name + Chapter 1 chip
            page.click('[data-mode="isaac-bosses"]')
            page.wait_for_timeout(200)
            page.evaluate("() => window.__quiz.loadSpecific('Monstro')")
            page.wait_for_timeout(300)
            assert not page.locator("#bonusTextBlock").is_visible(), "Bonus text must be hidden in Isaac Bosses"
            check_images_loaded(page, "Isaac Bosses unrevealed")
            page.screenshot(path=str(OUT / "rq_03_isaac_bosses.png"))

            page.fill("#primaryInput", "Monstro")
            page.click('[data-chip="ch1"]')
            page.click("#btnSubmit")
            page.wait_for_timeout(250)
            verdict2 = page.locator("#revealVerdict").text_content()
            print("Isaac Boss (Monstro + Ch1):", verdict2.strip())
            assert "+150 PTS" in verdict2, f"Expected +150 PTS, got: {verdict2}"

            # 3. STS2 RELICS — Picture Mode (Akabeko)
            page.click("#tabSts2")
            page.wait_for_timeout(200)
            page.click('[data-filter="picture"]')
            page.wait_for_timeout(200)
            page.evaluate("() => window.__quiz.loadSpecific('Akabeko')")
            page.wait_for_timeout(300)
            check_images_loaded(page, "STS2 Relics picture")
            page.screenshot(path=str(OUT / "rq_04_sts2_relic_pic.png"))

            page.fill("#primaryInput", "gain 8 vigor at the start of combat")
            page.fill("#bonusInput", "Akabeko")
            page.click('[data-chip="Uncommon"]')
            page.click("#btnSubmit")
            page.wait_for_timeout(250)
            verdict3 = page.locator("#revealVerdict").text_content()
            print("STS2 Relic Picture (Akabeko full):", verdict3.strip())
            assert "+200 PTS" in verdict3, f"Expected +200 PTS, got: {verdict3}"

            # 4. STS2 RELICS — Effect Mode (Akabeko)
            page.click('[data-filter="effect"]')
            page.wait_for_timeout(200)
            page.evaluate("() => window.__quiz.loadSpecific('Akabeko')")
            page.wait_for_timeout(300)
            assert not page.locator("#bonusTextBlock").is_visible(), "Bonus text must be hidden in STS2 Relic Effect mode"
            page.screenshot(path=str(OUT / "rq_05_sts2_relic_effect.png"))

            # Test Name Assist autocomplete
            page.click("#btnAssist")
            page.fill("#primaryInput", "akab")
            page.wait_for_timeout(150)
            ac_visible = page.locator("#primaryAcList").is_visible()
            print("Name Assist dropdown visible:", ac_visible)
            assert ac_visible, "Name Assist dropdown should appear"
            page.locator("#primaryAcList .ac-item").first.dispatch_event("mousedown")
            assert page.locator("#primaryInput").input_value() == "Akabeko"
            page.click('[data-chip="Uncommon"]')
            page.click("#btnSubmit")
            page.wait_for_timeout(300)
            verdict4 = page.locator("#revealVerdict").text_content()
            print("STS2 Relic Effect (Akabeko + Uncommon):", verdict4.strip())
            assert "+150 PTS" in verdict4, f"Expected +150 PTS, got: {verdict4}"
            check_images_loaded(page, "STS2 Relics effect reveal")

            # 5. STS2 CARDS — Textless Real Card Mode (Abrasive Power + Bash Attack)
            page.click('[data-mode="sts2-cards"]')
            page.wait_for_timeout(200)
            page.evaluate("() => window.__quiz.loadSpecific('Abrasive')")
            page.wait_for_timeout(350)
            check_images_loaded(page, "STS2 Card textless (Abrasive)")
            page.screenshot(path=str(OUT / "rq_06_sts2_card_textless.png"))

            page.fill("#primaryInput", "Abrasive")
            page.fill("#bonusInput", "sly gain 1 dexterity and 4 thorns")
            page.click("#btnSubmit")
            page.wait_for_timeout(600)
            verdict5 = page.locator("#revealVerdict").text_content()
            print("STS2 Card (Abrasive + effect):", verdict5.strip())
            assert "+175 PTS" in verdict5, f"Expected +175 PTS, got: {verdict5}"
            page.screenshot(path=str(OUT / "rq_07_sts2_card_revealed.png"))

            # Test completing a full 10-round run (quick skip remaining 9) -> Summary screen
            for _ in range(9):
                page.click("#btnNext")
                page.wait_for_timeout(60)
                page.click("#btnSkip")
                page.wait_for_timeout(60)
            page.click("#btnNext")
            page.wait_for_timeout(250)
            assert page.locator("#summaryCard").is_visible(), "Summary card should appear after 10 rounds"
            print("Summary screen title:", page.locator("#summaryTitle").text_content())

            # Test Codex modal search across tabs
            page.click("#btnCompendium")
            page.wait_for_timeout(200)
            assert page.locator("#codexModal").is_visible()
            page.click('[data-codex="isaac-items"]')
            page.fill("#codexSearch", "Sacred Heart")
            page.wait_for_timeout(150)
            assert "Sacred Heart" in page.locator("#codexGrid").text_content()
            page.click("#btnCloseCodex")

            # Test Mobile responsive layout (390x844) with zero horizontal overflow
            page.set_viewport_size({"width": 390, "height": 844})
            page.click("#btnPlayAgain")
            page.wait_for_timeout(300)
            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
            print("Mobile horizontal overflow:", overflow)
            assert not overflow, "Mobile layout has horizontal overflow!"
            page.screenshot(path=str(OUT / "rq_08_mobile.png"))

            browser.close()

        print("Console errors:", console_errors)
        print("Page errors:", page_errors)
        print("Failed same-origin requests:", failed_same_origin)
        assert not console_errors, f"Console errors: {console_errors}"
        assert not page_errors, f"Page errors: {page_errors}"
        assert not failed_same_origin, f"Failed requests: {failed_same_origin}"
        print("ALL ROGUELIKE QUIZ CHECKS PASSED!")
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
