"""PostgreSQL connection pool with pgvector registration."""

from __future__ import annotations

from psycopg import Connection
from psycopg_pool import ConnectionPool
from pgvector.psycopg import register_vector


def _configure_connection(conn: Connection) -> None:
    """Register pgvector type adapter only after the extension exists."""
    try:
        register_vector(conn)
    except Exception:
        # Extension may not exist yet before migration 001 runs.
        conn.rollback()


def create_pool(database_url: str, min_size: int = 1, max_size: int = 10) -> ConnectionPool:
    return ConnectionPool(
        conninfo=database_url,
        min_size=min_size,
        max_size=max_size,
        open=True,
        configure=_configure_connection,
        kwargs={"autocommit": False},
    )
