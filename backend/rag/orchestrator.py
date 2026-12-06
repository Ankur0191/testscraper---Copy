"""Explicit Chat / Investigate routing. RAG must never run implicitly."""
from __future__ import annotations

from typing import Any, Literal


ChatMode = Literal["chat", "investigate"]


def classify_request(
    message: str,
    conversation_id: str | None = None,
    mode: ChatMode = "chat",
) -> dict[str, Any]:
    """Route only according to the explicit composer mode, never keyword heuristics."""
    if mode == "investigate":
        return {
            "intent": "investigate",
            "requires_rag": True,
            "reuse_evidence": False,
            "reason": "The user explicitly selected Investigate.",
        }
    return {
        "intent": "chat",
        "requires_rag": False,
        "reuse_evidence": False,
        "reason": "Chat mode uses OpenAI and conversation memory without workspace retrieval.",
    }
