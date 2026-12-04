"""ASGI entrypoint used by Vercel's Python/FastAPI runtime.

The application implementation remains in api.app so local Uvicorn commands
and existing imports continue to work.
"""
from api.app import app

__all__ = ["app"]
