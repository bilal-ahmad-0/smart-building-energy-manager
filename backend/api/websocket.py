"""WebSocket hub: forwards bus messages from backend threads to all connected browsers."""
from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

log = logging.getLogger(__name__)


class ConnectionHub:
    """Thread-safe bridge: backend threads call :meth:`publish_threadsafe`; an asyncio task fans out."""

    def __init__(self) -> None:
        self._clients: dict[WebSocket, asyncio.Lock] = {}
        self._queue: asyncio.Queue | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._task: asyncio.Task | None = None

    async def start(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._queue = asyncio.Queue(maxsize=5000)
        self._task = asyncio.create_task(self._pump())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()

    @property
    def client_count(self) -> int:
        return len(self._clients)

    def publish_threadsafe(self, message: dict[str, Any]) -> None:
        """Called from any thread.  Never blocks; drops the message if the queue is full."""
        loop, queue = self._loop, self._queue
        if loop is None or queue is None or not self._clients:
            return
        text = json.dumps(message, default=str)

        def put() -> None:
            try:
                queue.put_nowait(text)
            except asyncio.QueueFull:
                pass

        loop.call_soon_threadsafe(put)

    async def _pump(self) -> None:
        assert self._queue is not None
        while True:
            text = await self._queue.get()
            dead = []
            for ws, lock in tuple(self._clients.items()):
                try:
                    async with lock:  # the hello snapshot is sent under the same lock, so it always comes first
                        await asyncio.wait_for(ws.send_text(text), timeout=2)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                self._clients.pop(ws, None)

    async def serve(self, ws: WebSocket, hello_factory: Callable[[], dict[str, Any]]) -> None:
        """Accept a client, send the full state, then keep the socket open (answers pings).

        The client is registered *before* the snapshot is taken and the pump waits on the client's lock
        until the hello has been sent, so no message published after the snapshot can be lost or overtake it.
        """
        await ws.accept()
        lock = asyncio.Lock()
        async with lock:
            self._clients[ws] = lock
            await ws.send_text(json.dumps({"type": "hello", "data": hello_factory()}, default=str))
        try:
            while True:
                text = await ws.receive_text()
                if text == "ping":
                    await ws.send_text(json.dumps({"type": "pong", "data": None}))
        except WebSocketDisconnect:
            pass
        except Exception:
            log.debug("websocket closed", exc_info=True)
        finally:
            self._clients.pop(ws, None)
