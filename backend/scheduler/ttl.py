"""
Scheduler TTL Configuration
=============================
Source of truth for how frequently each engine should re-run.

Design: TTLs are defined here, not hardcoded in the worker, so they
can be updated in one place. Future support for event-driven triggers
(e.g. quarterly earnings filing detected → trigger financial engine)
can be added alongside the TTL config without a scheduler rewrite.

Financial note: Financial intelligence will NOT use a simple fixed TTL.
When FinancialEngine is implemented, it should be triggered by:
  - Quarterly earnings schedule (fiscal calendar per company)
  - Filing detection via regulatory API webhooks
  - Manual analyst trigger via API
The financial TTL below is a fallback polling interval only.
"""
from __future__ import annotations

from datetime import timedelta

# Maps engine_id → how long to wait before re-running after a successful crawl
ENGINE_TTLS: dict[str, timedelta] = {
    "news":       timedelta(hours=1),
    "linkedin":   timedelta(hours=6),
    "governance": timedelta(days=7),
    "financial":  timedelta(days=90),   # Fallback polling — not the primary trigger
}

# Retry backoff on failure — progressive, capped at max
RETRY_BACKOFF_INITIAL: timedelta = timedelta(minutes=5)
RETRY_BACKOFF_MAX: timedelta     = timedelta(hours=2)

# All engine_ids the scheduler knows about
# (used to initialize data_source_state rows for new competitors)
ALL_ENGINE_IDS: list[str] = list(ENGINE_TTLS)


def get_retry_backoff(attempt: int) -> timedelta:
    """
    Exponential backoff: 5m, 10m, 20m, 40m, 80m, 120m (capped).
    attempt: number of consecutive failures (1-indexed).
    """
    seconds = RETRY_BACKOFF_INITIAL.total_seconds() * (2 ** (attempt - 1))
    capped  = min(seconds, RETRY_BACKOFF_MAX.total_seconds())
    return timedelta(seconds=capped)
