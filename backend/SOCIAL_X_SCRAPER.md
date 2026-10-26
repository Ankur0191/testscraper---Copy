# RivalMap X-first Social Intelligence

## Strategy

1. Read competitor definitions from the Supabase competitors table; do not hard-code the ten companies.
2. Maintain public social URLs in competitors.scraping_urls.socials and account-verification records in social_profiles.
3. Verify known X handles with the official X API. A profile URL/name is not, by itself, proof that a company owns the account.
4. Collect enabled official/regional profile timelines first. Optionally collect public third-party mentions using recent search.
5. Normalize posts, preserve source URLs/publication times, de-duplicate by competitor + external post ID, and persist run status.
6. Keep account/API failures isolated; honor API rate limits and do not use website automation or login-overlay removal.

## Install and configure

Run commands from backend/:

    pip install -r requirements.txt
    cp .env.example .env

Set these server-only values in .env:

    SUPABASE_URL=https://<project-ref>.supabase.co
    SUPABASE_SERVICE_ROLE_KEY=<server-only-service-role-key>
    X_BEARER_TOKEN=<official-X-developer-bearer-token>

Never expose the service-role key or X bearer token in frontend code, browser storage, repository files, or logs.

## Apply database schema and seed the profile registry

Review migrations/005_social_intelligence.sql and apply it to the correct Supabase project. Then preview the company/profile links:

    python seed_social_profiles.py

Only write changes after reviewing the output:

    python seed_social_profiles.py --apply

The seed is conservative: candidate/unknown accounts remain disabled for timeline collection. Rows in competitors.scraping_urls.socials preserve existing scraping URLs and record a status and evidence URL per platform.

## Run modes

Default is dry-run: it reads Supabase configuration but makes no X API requests or database writes.

    python social_x_scraper.py
    python social_x_scraper.py --execute --verify-only
    python social_x_scraper.py --execute
    python social_x_scraper.py --execute --include-mentions --max-total-posts 100 --budget-usd 1.50

--include-mentions searches recent public posts for competitor names; X search access depends on the developer account entitlement. The lookback is limited to 1–168 hours. Timeline collection is capped to 5–100 posts per account and to --max-total-posts overall. The app computes a maximum cost estimate before it starts and exits if it exceeds --budget-usd.

Cost estimates are configurable via X_ESTIMATED_POST_READ_USD and X_ESTIMATED_USER_READ_USD; verify these against the current X Developer Console before a live run. The estimate is not a bill. X may change pricing, entitlements, and rate limits.

## Cadence

Use the existing data_source_state scheduler only after the source type and interval are explicitly registered. Initial recommendation: hourly for enabled profile timelines where quota permits; do not run every competitor-name search hourly until observed volume, API entitlement, and costs justify it. Start with a daily public-mention search and raise frequency for specific high-signal competitors later.

## Important boundaries

- The collector uses only api.x.com/2 endpoints.
- It never uses Playwright against X and does not dismiss, hide, or bypass sign-in overlays.
- HTTP 401 means stop and fix credentials. HTTP 403/429 and unavailable endpoints are recorded as failures/access restrictions, not bypassed.
- An account is enabled only after its affiliation/source status is approved; the script records profile existence separately from an officially linked account.
- Re-check X developer terms, current endpoint access, pricing, and display/retention requirements before production launch.
