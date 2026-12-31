"""HTTP security headers middleware and sliding-window per-IP rate limiter."""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach SPBE-aligned defensive HTTP headers to every API response."""

    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        if request.url.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP rate limiter for sensitive API endpoints."""

    def __init__(self, rules: dict[str, tuple[int, int]]) -> None:
        # rules: path -> (max_requests, window_seconds)
        self.rules = rules
        self._buckets: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, path: str, client_ip: str) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        rule = self.rules.get(path)
        if rule is None:
            return True, 0
        max_reqs, window_sec = rule
        now = time.monotonic()
        cutoff = now - window_sec
        key = (path, client_ip)
        with self._lock:
            dq = self._buckets[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= max_reqs:
                retry_after = max(1, int(window_sec - (now - dq[0])) + 1)
                return False, retry_after
            dq.append(now)
            return True, 0


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, limiter: SlidingWindowRateLimiter) -> None:
        super().__init__(app)
        self.limiter = limiter

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "POST":
            client_ip = request.client.host if request.client else "unknown"
            allowed, retry_after = self.limiter.check(request.url.path, client_ip)
            if not allowed:
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": {
                            "code": "RATE_LIMIT_EXCEEDED",
                            "message": f"Terlalu banyak permintaan. Silakan coba lagi dalam {retry_after} detik.",
                        }
                    },
                    headers={"Retry-After": str(retry_after)},
                )
        return await call_next(request)
