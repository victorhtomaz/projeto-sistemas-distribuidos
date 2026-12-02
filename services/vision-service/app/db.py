"""PostgreSQL: banco `metadados`, schema `fotos` (criado por db/init/10-metadados.sh).

Tabelas:  fotos.fotos     -> uma linha por foto guardada no SeaweedFS
          fotos.analises  -> resultado do YOLO/Tesseract (status: pendente|processando|concluida|erro)
"""
import uuid
from datetime import datetime

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import config


def _conn():
    return psycopg.connect(config.DATABASE_URL, row_factory=dict_row)


def check() -> None:
    """Falha cedo se o banco/tabelas não existirem (ex.: volume antigo do Postgres)."""
    with _conn() as conn:
        conn.execute("SELECT 1 FROM fotos.fotos LIMIT 1")
        conn.execute("SELECT 1 FROM fotos.analises LIMIT 1")


def create_photo(
    *, object_key: str, captured_at: datetime, content_type: str, size: int
) -> tuple[uuid.UUID, uuid.UUID]:
    """Grava a foto e já abre a análise como 'processando' (uma transação)."""
    with _conn() as conn:
        foto_id = conn.execute(
            """
            INSERT INTO fotos.fotos (bucket, objeto_chave, capturada_em, content_type, tamanho_bytes)
            VALUES (%s, %s, %s, %s, %s) RETURNING id
            """,
            (config.S3_BUCKET, object_key, captured_at, content_type, size),
        ).fetchone()["id"]
        analise_id = conn.execute(
            "INSERT INTO fotos.analises (foto_id, status, modelo) VALUES (%s, 'processando', %s) RETURNING id",
            (foto_id, config.YOLO_MODEL),
        ).fetchone()["id"]
    return foto_id, analise_id


def finish_analysis(
    analise_id: uuid.UUID,
    *,
    detections: list[dict] | None = None,
    ocr_text: str | None = None,
    duration_ms: int | None = None,
    error: str | None = None,
) -> None:
    detections = detections or []
    with _conn() as conn:
        conn.execute(
            """
            UPDATE fotos.analises
               SET status = %s, deteccoes = %s, ocr_executado = %s, texto_ocr = %s,
                   erro = %s, duracao_ms = %s, processada_em = now()
             WHERE id = %s
            """,
            (
                "erro" if error else "concluida",
                Jsonb(detections),
                bool(detections) and not error,  # OCR só roda se o YOLO achou objeto
                ocr_text,
                error,
                duration_ms,
                analise_id,
            ),
        )


_SELECT = """
    SELECT f.id, f.capturada_em, a.status, a.deteccoes, a.ocr_executado, a.texto_ocr, a.erro
      FROM fotos.fotos f
      LEFT JOIN LATERAL (
            SELECT * FROM fotos.analises WHERE foto_id = f.id ORDER BY criada_em DESC LIMIT 1
      ) a ON true
"""


def list_photos(start: datetime, end: datetime) -> list[dict]:
    with _conn() as conn:
        return conn.execute(
            _SELECT + " WHERE f.capturada_em >= %s AND f.capturada_em <= %s ORDER BY f.capturada_em",
            (start, end),
        ).fetchall()


def get_photo_row(foto_id: uuid.UUID) -> dict | None:
    with _conn() as conn:
        return conn.execute(_SELECT + " WHERE f.id = %s", (foto_id,)).fetchone()


def get_object_key(foto_id: uuid.UUID) -> str | None:
    with _conn() as conn:
        row = conn.execute("SELECT objeto_chave FROM fotos.fotos WHERE id = %s", (foto_id,)).fetchone()
    return row["objeto_chave"] if row else None
