# RivalMap Intelligence Backend — Phase 1

Crawler-only backend. No auth, database, or frontend integration yet.

## Engines
- LinkedIn jobs: based on the existing working scraper.
- LinkedIn company posts: authenticated Playwright session.
- Governance: board, executives, shareholders from configured public URLs.
- News: news, acquisitions, announcements from configured URLs.

## Setup

```bash
cd backend
python -m venv .venv
# activate the venv
pip install -r requirements.txt
playwright install chromium
```

Never commit `storage/session/linkedin_state.json`.

## Save LinkedIn session

```bash
python save_session.py
```

## Run company crawl

```bash
python main.py --company SGS
```

Use `--headed` when browser visibility is helpful for debugging.

## Notes

The source-URL configuration is intentionally separate from crawler logic. Add or change a company's URLs under `config/companies/` without modifying the engine code.
