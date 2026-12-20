"""FastAPI application entry point.

Run from the project root::

    python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import router
from backend.api.websocket import ConnectionHub
from backend.core.system_state import SystemState


def create_app(autostart: bool | None = None, seed: int | None = None) -> FastAPI:
    """Application factory (tests call it with ``autostart=False``)."""
    if autostart is None:
        autostart = os.getenv("SBEM_AUTOSTART", "1") not in ("0", "false", "False")
    if seed is None and os.getenv("SBEM_SEED"):
        seed = int(os.environ["SBEM_SEED"])

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        hub = ConnectionHub()
        await hub.start()
        system = SystemState(seed=seed)
        system.bus.subscribe(hub.publish_threadsafe)
        app.state.system = system
        app.state.hub = hub
        system.start(autostart=autostart)
        try:
            yield
        finally:
            system.shutdown()
            await hub.stop()

    app = FastAPI(title="Smart Building Energy Manager", version="1.0.0", lifespan=lifespan)
    origins = os.getenv("SBEM_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in origins], allow_methods=["*"],
                       allow_headers=["*"])
    app.include_router(router)

    @app.websocket("/ws")
    async def ws_endpoint(ws: WebSocket) -> None:
        await app.state.hub.serve(ws, app.state.system.full_state)

    return app


app = create_app()
