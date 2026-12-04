"""Index one RivalMap workspace into the private RAG projection."""
from __future__ import annotations

import argparse
import json

from rag.indexer import RagIndexer
from supabase_client import get_supabase


def main() -> None:
    parser = argparse.ArgumentParser(description="Incrementally index RivalMap source records for RAG.")
    parser.add_argument("--organization-id", required=True, help="Workspace UUID; selected by the operator, not by an end-user request.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Read source rows and estimate documents/chunks without PostgreSQL writes or OpenAI calls.",
    )
    args = parser.parse_args()
    indexer = RagIndexer(get_supabase())
    result = (
        indexer.preview_organization(args.organization_id)
        if args.dry_run
        else indexer.index_organization(args.organization_id)
    )
    print(json.dumps(result, indent=2, default=str))


if __name__ == "__main__":
    main()
