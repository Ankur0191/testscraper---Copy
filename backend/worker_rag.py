"""Run a bounded batch of RivalMap embedding jobs."""
from __future__ import annotations

import argparse
import json

from rag.worker import (
    DEFAULT_CHUNK_BATCH_SIZE,
    DEFAULT_JOB_BATCH_SIZE,
    process_jobs,
)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate embeddings for a bounded number of pending RivalMap RAG jobs."
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_JOB_BATCH_SIZE,
        help="Maximum jobs leased per database batch (1-100).",
    )
    parser.add_argument(
        "--max-jobs",
        type=int,
        default=DEFAULT_JOB_BATCH_SIZE,
        help="Maximum total jobs processed in this invocation. Increase explicitly for a larger run.",
    )
    parser.add_argument(
        "--chunk-batch-size",
        type=int,
        default=DEFAULT_CHUNK_BATCH_SIZE,
        help="Maximum chunks combined into one Embeddings API request (default: 64).",
    )
    parser.add_argument("--worker-id", default=None)
    args = parser.parse_args()
    result = process_jobs(
        batch_size=args.batch_size,
        worker_id=args.worker_id,
        max_jobs=args.max_jobs,
        chunk_batch_size=args.chunk_batch_size,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
