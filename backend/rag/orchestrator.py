"""Lightweight, deterministic routing for RivalMap Copilot requests."""
from __future__ import annotations

import re
from typing import Any

_DIRECT_PATTERNS = (
    re.compile(r"^(hi|hello|hey|good morning|good afternoon|good evening)[!. ]*$", re.I),
    re.compile(r"^(thanks|thank you|thx|got it|understood)[!. ]*$", re.I),
    re.compile(r"^(who are you|what can you do|what is rivalmap|help)[?.! ]*$", re.I),
    re.compile(r"^(which|what) (ai )?(model|llm)( is this| are you using)?[?!. ]*$", re.I),
    re.compile(r"^(what model powers this|tell me your model|identify your model)[?!. ]*$", re.I),
)

_REUSE_PATTERNS = (
    re.compile(r"\b(s\d{1,2})\b", re.I),
    re.compile(r"\b(this source|that source|the second source|the first source|those sources|these records)\b", re.I),
    re.compile(r"\b(that finding|those findings|the previous answer|your last answer|what you just said|the above)\b", re.I),
    re.compile(r"\b(elaborate|expand on that|explain that|why is that|why does that matter|why does it matter|what does that mean|what does this imply|break that down|more on this|summarize that)\b", re.I),
    re.compile(r"^(and why|why|how so|can you elaborate|tell me more|go deeper|go on|more|explain|expand)[?.! ]*$", re.I),
)

_FRESHNESS_TERMS = re.compile(
    r"\b(latest|newest|current|currently|today|yesterday|this week|this month|recent|"
    r"new developments|what changed|as of now|updated|fresh data)\b",
    re.I,
)
_DOMAIN_SHIFT_TERMS = re.compile(
    r"\b(hiring|jobs|recruitment|technology|digital|financial|revenue|margin|"
    r"investment|acquisition|merger|m&a|regulatory|regulation|lawsuit|risk|"
    r"customer|contract|pricing|market share|expansion|launch)\b",
    re.I,
)


def classify_request(message: str, conversation_id: str | None = None) -> dict[str, Any]:
    """Choose the cheapest safe route; new competitor facts default to fresh RAG."""
    text = " ".join((message or "").strip().split())
    if any(pattern.search(text) for pattern in _DIRECT_PATTERNS):
        intent = "direct"
        reason = "The request is conversational or asks about the assistant itself."
        return {"intent": intent, "requires_rag": False, "reuse_evidence": False, "reason": reason}

    if conversation_id and not _FRESHNESS_TERMS.search(text):
        is_referential = any(pattern.search(text) for pattern in _REUSE_PATTERNS)
        is_short_followup = len(text.split()) <= 8 and bool(
            re.match(r"^(and|also|why|how|what about|how about|which one|the second|the first)\b", text, re.I)
        )
        # A switch to a new intelligence domain needs fresh evidence, even in an active chat.
        if (is_referential or is_short_followup) and not _DOMAIN_SHIFT_TERMS.search(text):
            return {
                "intent": "conversation_followup",
                "requires_rag": False,
                "reuse_evidence": True,
                "reason": "The message refers to the active investigation and does not request a new or time-sensitive topic.",
            }

    return {
        "intent": "fresh_research",
        "requires_rag": True,
        "reuse_evidence": False,
        "reason": "The request needs workspace evidence or may introduce a new intelligence topic.",
    }
