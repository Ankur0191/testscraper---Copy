"""Small, bounded client for the official X API v2.

Do not use this client for website scraping. API access and rate limits depend on
the developer project's entitlement and are controlled by X.
"""
from __future__ import annotations

import json
import os
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen


DEFAULT_BASE_URL = "https://api.x.com/2"


class XAPIError(RuntimeError):
    """Sanitized X API error; never contains authorization headers or tokens."""

    def __init__(self, status_code: int | None, message: str):
        self.status_code = status_code
        super().__init__(message)


class XAPIClient:
    def __init__(
        self,
        bearer_token: str | None = None,
        *,
        timeout: float = 25.0,
        max_retries: int = 2,
        base_url: str = DEFAULT_BASE_URL,
    ) -> None:
        self.bearer_token = (bearer_token or os.getenv("X_BEARER_TOKEN", "")).strip()
        if not self.bearer_token:
            raise ValueError("X_BEARER_TOKEN is not configured.")
        self.timeout = timeout
        self.max_retries = max(0, min(max_retries, 4))
        self.base_url = base_url.rstrip("/")

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        url = f"{self.base_url}/{path.lstrip('/')}"
        cleaned = {k: v for k, v in (params or {}).items() if v is not None and v != ""}
        if cleaned:
            url += "?" + urlencode(cleaned, doseq=True)
        request = Request(
            url,
            headers={
                "Authorization": f"Bearer {self.bearer_token}",
                "Accept": "application/json",
                "User-Agent": "RivalMap-Social-Intelligence/1.0",
            },
            method="GET",
        )

        for attempt in range(self.max_retries + 1):
            try:
                with urlopen(request, timeout=self.timeout) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                if not isinstance(payload, dict):
                    raise XAPIError(None, "X API returned an unexpected response.")
                if payload.get("errors") and not payload.get("data"):
                    errors = payload["errors"]
                    detail = "; ".join(
                        str(e.get("detail") or e.get("title") or "API error")
                        for e in errors[:3]
                        if isinstance(e, dict)
                    )
                    raise XAPIError(None, detail or "X API request failed.")
                return payload
            except HTTPError as exc:
                body = exc.read().decode("utf-8", errors="replace")
                try:
                    parsed = json.loads(body)
                    detail = parsed.get("detail") or parsed.get("title") or parsed.get("errors")
                    if isinstance(detail, list):
                        detail = "; ".join(
                            str(item.get("message") or item.get("detail") or item)
                            for item in detail[:3]
                        )
                except (json.JSONDecodeError, AttributeError):
                    detail = body[:300]
                safe_detail = str(detail or "request rejected")[:500]

                retryable = exc.code == 429 or exc.code in (500, 502, 503, 504)
                if retryable and attempt < self.max_retries:
                    retry_after = exc.headers.get("retry-after")
                    try:
                        delay = float(retry_after) if retry_after else min(2 ** attempt, 8)
                    except ValueError:
                        delay = min(2 ** attempt, 8)
                    time.sleep(max(1.0, min(delay, 30.0)))
                    continue
                raise XAPIError(exc.code, f"X API HTTP {exc.code}: {safe_detail}") from None
            except URLError as exc:
                if attempt < self.max_retries:
                    time.sleep(min(2 ** attempt, 8))
                    continue
                raise XAPIError(None, f"X API network error: {exc.reason}") from None
            except (TimeoutError, json.JSONDecodeError) as exc:
                if attempt < self.max_retries:
                    time.sleep(min(2 ** attempt, 8))
                    continue
                raise XAPIError(None, f"X API response failed: {type(exc).__name__}") from None

        raise XAPIError(None, "X API request exhausted its retry budget.")

    def user_by_username(self, username: str) -> dict[str, Any] | None:
        handle = normalize_handle(username)
        try:
            payload = self._get(
                f"users/by/username/{quote(handle, safe='')}",
                {
                    "user.fields": "id,name,username,description,url,verified,public_metrics,created_at",
                },
            )
        except XAPIError as exc:
            if exc.status_code == 404:
                return None
            raise
        data = payload.get("data")
        return data if isinstance(data, dict) else None

    def user_posts(self, user_id: str, *, max_results: int = 20) -> list[dict[str, Any]]:
        limit = max(5, min(int(max_results), 100))
        payload = self._get(
            f"users/{quote(str(user_id), safe='')}/tweets",
            {
                "max_results": limit,
                "tweet.fields": "id,text,author_id,created_at,lang,public_metrics,conversation_id,referenced_tweets,entities",
                "exclude": "retweets",
            },
        )
        data = payload.get("data") or []
        return [item for item in data if isinstance(item, dict)]

    def recent_search(self, query: str, *, max_results: int = 20, start_time: str | None = None) -> dict[str, Any]:
        limit = max(10, min(int(max_results), 100))
        payload = self._get(
            "tweets/search/recent",
            {
                "query": query,
                "max_results": limit,
                "start_time": start_time,
                "tweet.fields": "id,text,author_id,created_at,lang,public_metrics,conversation_id,referenced_tweets,entities",
                "expansions": "author_id",
                "user.fields": "id,name,username,description,url,verified,public_metrics",
            },
        )
        if not isinstance(payload, dict):
            raise XAPIError(None, "X API search returned an unexpected response.")
        return payload


def normalize_handle(value: str) -> str:
    """Normalize a username without guessing a username from a company name."""
    handle = (value or "").strip()
    if handle.startswith("https://x.com/"):
        handle = handle.removeprefix("https://x.com/")
    elif handle.startswith("https://twitter.com/"):
        handle = handle.removeprefix("https://twitter.com/")
    handle = handle.split("/", 1)[0].split("?", 1)[0].strip().lstrip("@")
    if not handle or len(handle) > 15 or not all(ch.isalnum() or ch == "_" for ch in handle):
        raise ValueError(f"Invalid X username: {value!r}")
    return handle


def post_url(post_id: str, username: str | None = None) -> str:
    safe_user = normalize_handle(username) if username else None
    if safe_user:
        return f"https://x.com/{safe_user}/status/{quote(str(post_id), safe='')}"
    return f"https://x.com/i/web/status/{quote(str(post_id), safe='')}"


def normalize_post(
    post: dict[str, Any],
    *,
    organization_id: str,
    competitor_id: str,
    source_kind: str,
    username_fallback: str | None = None,
    includes: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Map the minimum useful post fields to RivalMap's storage schema."""
    post_id = str(post.get("id") or "").strip()
    if not post_id:
        raise ValueError("X API post is missing its id.")

    users = (includes or {}).get("users") or []
    author_username = username_fallback
    author_id = str(post.get("author_id") or "") or None
    for user in users:
        if isinstance(user, dict) and str(user.get("id")) == author_id:
            author_username = user.get("username") or author_username
            break

    metrics = post.get("public_metrics")
    if not isinstance(metrics, dict):
        metrics = {}
    # Store bounded, relevant metrics, not the complete API response.
    compact_metrics = {
        key: metrics[key]
        for key in ("like_count", "reply_count", "retweet_count", "quote_count", "impression_count", "bookmark_count")
        if isinstance(metrics.get(key), (int, float))
    }
    published_at = post.get("created_at")
    if published_at and not str(published_at).endswith("Z") and "+" not in str(published_at):
        # Keep the API's ISO timestamp intact; Supabase can parse the timestamp.
        published_at = str(published_at)

    return {
        "organization_id": organization_id,
        "competitor_id": competitor_id,
        "platform": "x",
        "external_id": post_id,
        "author_id": author_id,
        "author_username": author_username,
        "post_url": post_url(post_id, author_username),
        "post_text": str(post.get("text") or "")[:25000],
        "published_at": published_at,
        "language": post.get("lang"),
        "public_metrics": compact_metrics,
        "source_kind": source_kind,
        "metadata": {"conversation_id": post.get("conversation_id")} if post.get("conversation_id") else {},
    }


def estimated_max_cost_usd(
    *,
    max_posts: int,
    user_lookups: int,
    post_read_usd: float | None = None,
    user_read_usd: float | None = None,
) -> float:
    """Conservative estimate using configurable estimates; verify current X pricing."""
    post_cost = float(os.getenv("X_ESTIMATED_POST_READ_USD", "0.005")) if post_read_usd is None else post_read_usd
    user_cost = float(os.getenv("X_ESTIMATED_USER_READ_USD", "0.010")) if user_read_usd is None else user_read_usd
    post_cost = max(0.0, post_cost)
    user_cost = max(0.0, user_cost)
    return round(max(0, max_posts) * post_cost + max(0, user_lookups) * user_cost, 4)
