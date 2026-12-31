"""Persist one validated classification per notification without changing read state."""
import os
import time
from uuid import uuid4
from fastapi import HTTPException
from .assistant import Request, generate

TABLE = "intelligence_notifications"
FIELDS = "id,title,summary,created_at,payload"


def classify(db, org, ids=None):
    from openai import OpenAI
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Classification is not configured.")
    def scoped(builder):
        return builder.eq("organization_id", str(org))
    query = scoped(db.table(TABLE).select(FIELDS))
    if ids:
        query = query.in_("id", list(dict.fromkeys(ids)))
    else:
        query = query.is_("payload->ai_assessment", "null")
    rows = query.order("created_at", desc=True).limit(20).execute().data
    results = {}
    claims = []
    now = int(time.time())
    for row in rows:
        payload = row["payload"] or {}
        if not isinstance(payload, dict):
            continue
        if payload.get("ai_assessment"):
            results[row["id"]] = payload["ai_assessment"]
            continue
        lease = payload.get("rm_ai_lease")
        if lease and str(lease).split("-")[0].isdigit() and int(lease.split("-")[0]) > now:
            continue
        token = f"{now + 300}-{uuid4()}"
        update = scoped(db.table(TABLE).update({"payload": {**payload, "rm_ai_lease": token}})).eq("id", row["id"]).is_("payload->ai_assessment", "null")
        update = update.eq("payload->>rm_ai_lease", lease) if lease else update.is_("payload->>rm_ai_lease", "null")
        if update.execute().data:
            claims.append((row, payload, token))
    if not claims:
        return results
    request = Request(organization_id=org, task="alerts", items=[
        {"title": (r["title"] or "Notification")[:300],
         "detail": " · ".join(str(x) for x in (p.get("company_name"), p.get("published_at"),
                      r["created_at"], r.get("summary") or p.get("article_text") or p.get("full_text")) if x)[:1500]}
        for r,p,_ in claims])
    with OpenAI(api_key=key, timeout=45,max_retries=1) as client:
        labels = generate(client, request)["labels"]
    for (row,payload,token), label in zip(claims, labels):
        result = {k:label[k] for k in ("label","urgent","reason")}
        saved = scoped(db.table(TABLE).update({"payload":{**payload, "ai_assessment":result}})).eq("id",row["id"]).eq("payload->>rm_ai_lease",token).execute().data
        if saved:
            results[row["id"]] = result
    return results
