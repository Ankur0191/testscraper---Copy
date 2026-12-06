"""FastAPI routes for authenticated RivalMap Executive Copilot."""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field

from rag.agent import RagAgentError, answer_chat
from rag.db import RagConfigurationError, connect
from rag.sources import PILLAR_SLUGS
from supabase_client import get_supabase

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["RivalMap AI"])


class ScreenContext(BaseModel):
    url: str = Field(default="", max_length=2048)
    pathname: str = Field(default="", max_length=512)
    title: str = Field(default="", max_length=300)
    headings: list[str] = Field(default_factory=list, max_length=8)
    selected_text: str = Field(default="", max_length=2000)
    visible_text: str = Field(default="", max_length=7000)
    captured_at: str = Field(default="", max_length=64)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)
    organization_id: str | None = None
    conversation_id: str | None = None
    mode: Literal["chat", "investigate"] = "chat"
    screen_context: ScreenContext | None = None
    pillar_slugs: list[str] = Field(default_factory=list, max_length=12)
    competitor_ids: list[str] = Field(default_factory=list, max_length=50)


class AuthenticatedUser(BaseModel):
    user_id: str


def _verify_supabase_access_token(authorization: str | None) -> AuthenticatedUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="A Supabase access token is required.")
    token = authorization.split(" ", 1)[1].strip()
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    api_key = os.getenv("SUPABASE_ANON_KEY") or os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if not supabase_url or not api_key:
        raise HTTPException(status_code=500, detail="Supabase Auth is not configured on the backend.")
    request = urllib.request.Request(
        f"{supabase_url}/auth/v1/user",
        headers={"apikey": api_key, "Authorization": f"Bearer {token}", "Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code in (400, 401, 403):
            raise HTTPException(status_code=401, detail="The Supabase access token is invalid or expired.") from exc
        raise HTTPException(status_code=503, detail="Supabase Auth could not validate the current session.") from exc
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="Supabase Auth is temporarily unavailable.") from exc
    user_id = payload.get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Supabase Auth did not return a valid user.")
    return AuthenticatedUser(user_id=str(user_id))


def require_user(authorization: str | None = Header(default=None, alias="Authorization")) -> AuthenticatedUser:
    return _verify_supabase_access_token(authorization)


def _resolve_organization(user_id: str, requested_org_id: str | None) -> str:
    try:
        response = (
            get_supabase().table("organization_members")
            .select("organization_id")
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Workspace membership could not be verified.") from exc
    memberships = sorted({str(row["organization_id"]) for row in (response.data or []) if row.get("organization_id")})
    if not memberships:
        raise HTTPException(status_code=403, detail="This account is not a member of a RivalMap workspace.")
    if requested_org_id:
        if requested_org_id not in memberships:
            raise HTTPException(status_code=403, detail="You do not have access to the requested workspace.")
        return requested_org_id
    if len(memberships) > 1:
        raise HTTPException(status_code=400, detail="Select a workspace before starting an AI conversation.")
    return memberships[0]


def _validate_filters(organization_id: str, pillars: list[str], competitor_ids: list[str]) -> tuple[list[str] | None, list[str] | None]:
    unknown = sorted(set(pillars) - set(PILLAR_SLUGS))
    if unknown:
        raise HTTPException(status_code=422, detail={"unknown_pillars": unknown})
    if len(set(pillars)) != len(pillars):
        raise HTTPException(status_code=422, detail="Duplicate pillar filters are not allowed.")
    if len(set(competitor_ids)) != len(competitor_ids):
        raise HTTPException(status_code=422, detail="Duplicate competitor filters are not allowed.")
    if competitor_ids:
        try:
            response = (
                get_supabase().table("competitors")
                .select("id")
                .eq("organization_id", organization_id)
                .in_("id", competitor_ids)
                .execute()
            )
            allowed = {str(row["id"]) for row in (response.data or [])}
        except Exception as exc:
            raise HTTPException(status_code=503, detail="Competitor access could not be verified.") from exc
        if allowed != set(competitor_ids):
            raise HTTPException(status_code=403, detail="One or more selected competitors are outside this workspace.")
    return pillars or None, competitor_ids or None


@router.post("/chat")
def chat(body: ChatRequest, user: AuthenticatedUser = Depends(require_user)) -> dict[str, Any]:
    organization_id = _resolve_organization(user.user_id, body.organization_id)
    pillars, competitors = _validate_filters(organization_id, body.pillar_slugs, body.competitor_ids)
    screen_context = body.screen_context.model_dump() if body.screen_context else None
    if screen_context:
        captured_chars = sum(
            len(item) if isinstance(item, str)
            else sum(len(str(part)) for part in item) if isinstance(item, list)
            else 0
            for item in screen_context.values()
        )
        if captured_chars > 11500:
            raise HTTPException(status_code=422, detail="Screen context is too large. Capture a shorter visible page.")
    try:
        return answer_chat(
            organization_id=organization_id,
            user_id=user.user_id,
            message=body.message,
            conversation_id=body.conversation_id,
            mode=body.mode,
            screen_context=screen_context,
            pillar_slugs=pillars,
            competitor_ids=competitors,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (RagConfigurationError, RagAgentError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        # Keep details in server logs only; never expose SQL, prompts, tokens, or provider bodies.
        logger.exception("Unexpected /ai/chat failure after workspace authorization")
        raise HTTPException(status_code=502, detail="RivalMap AI could not complete this request.") from exc


@router.get("/conversations")
def list_conversations(
    organization_id: str | None = Query(default=None),
    user: AuthenticatedUser = Depends(require_user),
) -> dict[str, Any]:
    resolved_org = _resolve_organization(user.user_id, organization_id)
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT id, title, status, last_message_at, created_at, updated_at
                FROM ai.conversations
                WHERE organization_id = %s AND user_id = %s
                ORDER BY COALESCE(last_message_at, created_at) DESC
                LIMIT 50
                """,
                (resolved_org, user.user_id),
            )
            return {"conversations": list(cursor.fetchall())}


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    organization_id: str | None = Query(default=None),
    user: AuthenticatedUser = Depends(require_user),
) -> dict[str, Any]:
    resolved_org = _resolve_organization(user.user_id, organization_id)
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT id, title, status, created_at, updated_at
                FROM ai.conversations
                WHERE id = %s AND organization_id = %s AND user_id = %s
                """,
                (conversation_id, resolved_org, user.user_id),
            )
            conversation = cursor.fetchone()
            if not conversation:
                raise HTTPException(status_code=404, detail="Conversation not found.")
            cursor.execute(
                """
                SELECT m.id, m.role, m.content, m.answer_mode, m.model, m.created_at,
                       m.retrieval_metadata,
                       COALESCE(
                         jsonb_agg(
                           jsonb_build_object(
                             'citation_index', c.citation_index,
                             'quote', c.quote,
                             'source', c.source_snapshot,
                             'score', c.retrieval_score
                           ) ORDER BY c.citation_index
                         ) FILTER (WHERE c.id IS NOT NULL),
                         '[]'::jsonb
                       ) AS citations
                FROM ai.messages AS m
                LEFT JOIN ai.message_citations AS c
                  ON c.organization_id = m.organization_id AND c.message_id = m.id
                WHERE m.organization_id = %s AND m.conversation_id = %s AND m.user_id = %s
                GROUP BY m.id
                ORDER BY m.created_at ASC
                """,
                (resolved_org, conversation_id, user.user_id),
            )
            messages = list(cursor.fetchall())
    return {"conversation": conversation, "messages": messages}
