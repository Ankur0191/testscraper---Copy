"""Run pending RivalMap embedding jobs: python worker_rag.py --batch-size 10."""
from __future__ import annotations

import argparse
import json

from rag.worker import process_jobs


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate embeddings for pending RivalMap RAG chunks.")
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--worker-id", default=None)
    args = parser.parse_args()
    print(json.dumps(process_jobs(args.batch_size, args.worker_id), indent=2))


if __name__ == "__main__":
    main()
