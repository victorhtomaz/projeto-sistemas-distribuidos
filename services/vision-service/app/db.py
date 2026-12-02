"""PostgreSQL (banco `vision_service`, separado do banco de usuários)."""
import uuid
from datetime import datetime

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS photos (
    id           UUID PRIMARY KEY,
    object_key   TEXT        NOT NULL UNIQUE,
    captured_at  TIMESTAMPTZ NOT NULL,
    detections   JSONB       NOT NULL DEFAULT '[]'::jsonb,
    ocr_text     TEXT,
    uploaded_by  TEXT        NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- A consulta do cliente é sempre por período:
CREATE INDEX IF NOT EXISTS idx_photos_captured_at ON photos (captured_at);
"""


def _conn():
    return psycopg.connect(config.DATABASE_URL, row_factory=dict_row)


def init_schema() -> None:
    with _conn() as conn:
        conn.execute(SCHEMA)


def insert_photo(
    *,
    object_key: str,
    captured_at: datetime,
    detections: list[dict],
    ocr_text: str | None,
    uploaded_by: str,
) -> dict:
    photo_id = uuid.uuid4()
    with _conn() as conn:
        row = conn.execute(
            """
            INSERT INTO photos (id, object_key, captured_at, detections, ocr_text, uploaded_by)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, object_key, captured_at, detections, ocr_text, uploaded_by
            """,
            (photo_id, object_key, captured_at, Jsonb(detections), ocr_text, uploaded_by),
        ).fetchone()
    return row


def list_photos(start: datetime, end: datetime) -> list[dict]:
    with _conn() as conn:
        return conn.execute(
            """
            SELECT id, captured_at, detections, ocr_text
            FROM photos
            WHERE captured_at >= %s AND captured_at <= %s
            ORDER BY captured_at
            """,
            (start, end),
        ).fetchall()


def get_photo(photo_id: uuid.UUID) -> dict | None:
    with _conn() as conn:
        return conn.execute(
            "SELECT id, object_key, captured_at FROM photos WHERE id = %s", (photo_id,)
        ).fetchone()
