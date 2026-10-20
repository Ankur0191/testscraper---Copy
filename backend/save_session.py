from __future__ import annotations

from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_DIR = Path(__file__).resolve().parent
STATE_FILE = BASE_DIR / "storage" / "session" / "linkedin_state.json"


def main() -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        print("Opening LinkedIn...")
        page.goto("https://www.linkedin.com/login", wait_until="domcontentloaded")
        print("Login manually in the browser, complete any verification, then return here.")
        input("Press ENTER after you are logged in... ")
        context.storage_state(path=str(STATE_FILE))
        print(f"Session saved to: {STATE_FILE}")
        browser.close()


if __name__ == "__main__":
    main()
