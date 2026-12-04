"""Copy only workspace reference rows from Supabase into the local RAG database.

The source Supabase project is read-only for this script. It copies:
- one organization row
- that organization's competitor rows
- organization membership user IDs (not passwords or tokens)

No intelligence source records, secrets, or embeddings are copied.
"""
from __future__ import annotations

import argparse
import json
from typing import Any

from rag.db import connect
from supabase_client import get_supabase


def sync_workspace(organization_id: str) -> dict[str, Any]:
    if not organization_id:
        raise ValueError("organization_id is required")

    source = get_supabase()
    organization_response = (
        source.table("organizations")
        .select("id,name,slug")
        .eq("id", organization_id)
        .single()
        .execute()
    )
    organization = organization_response.data
    if not organization:
        raise RuntimeError("The organization was not found in the configured Supabase project.")

    competitors_response = (
        source.table("competitors")
        .select("id,organization_id,name")
        .eq("organization_id", organization_id)
        .order("id")
        .execute()
    )
    competitors = competitors_response.data or []

    members_response = (
        source.table("organization_members")
        .select("organization_id,user_id,role,joined_at")
        .eq("organization_id", organization_id)
        .order("user_id")
        .execute()
    )
    members = [
        row for row in (members_response.data or [])
        if row.get("user_id")
    ]

    with connect() as connection:
        with connection.transaction():
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO public.organizations (id, name, slug)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (id) DO UPDATE
                    SET name = EXCLUDED.name, slug = EXCLUDED.slug
                    """,
                    (organization["id"], organization["name"], organization["slug"]),
                )

                for competitor in competitors:
                    cursor.execute(
                        """
                        INSERT INTO public.competitors (id, organization_id, name)
                        VALUES (%s, %s, %s)
                        ON CONFLICT (organization_id, id) DO UPDATE
                        SET name = EXCLUDED.name
                        """,
                        (
                            competitor["id"],
                            competitor["organization_id"],
                            competitor["name"],
                        ),
                    )

                for member in members:
                    cursor.execute(
                        """
                        INSERT INTO auth.users (id)
                        VALUES (%s)
                        ON CONFLICT (id) DO NOTHING
                        """,
                        (member["user_id"],),
                    )
                    cursor.execute(
                        """
                        INSERT INTO public.organization_members (
                            organization_id, user_id, role, joined_at
                        )
                        VALUES (%s, %s, %s, COALESCE(%s::timestamptz, now()))
                        ON CONFLICT (organization_id, user_id) DO UPDATE
                        SET role = EXCLUDED.role, joined_at = EXCLUDED.joined_at
                        """,
                        (
                            member["organization_id"],
                            member["user_id"],
                            member.get("role") or "member",
                            member.get("joined_at"),
                        ),
                    )

    return {
        "organization_id": organization["id"],
        "organization_name": organization["name"],
        "competitors_synced": len(competitors),
        "members_synced": len(members),
        "intelligence_rows_copied": 0,
        "openai_api_calls": 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed only local tenant reference rows for the RAG pilot."
    )
    parser.add_argument("--organization-id", required=True)
    args = parser.parse_args()
    print(json.dumps(sync_workspace(args.organization_id), indent=2, default=str))


if __name__ == "__main__":
    main()
