"""Run async workflows in a Playwright-compatible event loop (Windows + uvicorn)."""

from __future__ import annotations

import asyncio
import sys
from collections.abc import Coroutine
from typing import Any, TypeVar

T = TypeVar("T")


def ensure_windows_proactor_policy() -> None:
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())


def run_coro_sync(coro: Coroutine[Any, Any, T]) -> T:
    """
    Run a coroutine from a worker thread with an event loop that supports
    asyncio subprocesses (required by Playwright on Windows).
    """
    ensure_windows_proactor_policy()
    return asyncio.run(coro)


async def run_playwright_workflow(coro: Coroutine[Any, Any, T]) -> T:
    """
    On Windows, uvicorn's loop cannot spawn Playwright's driver process.
    Run the coroutine in a dedicated thread with ProactorEventLoop.
    """
    if sys.platform == "win32":
        return await asyncio.to_thread(run_coro_sync, coro)
    return await coro
