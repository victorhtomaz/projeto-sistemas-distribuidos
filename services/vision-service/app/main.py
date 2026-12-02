"""API do serviço de visão.

POST /photos            (admin)   envia a foto: EXIF -> SeaweedFS -> YOLO/Tesseract -> Postgres
GET  /photos?from&to    (logado)  lista fotos de um período com o que foi identificado
GET  /photos/{id}/image (logado)  devolve o arquivo da foto
"""
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, File, HTTPException, Query, Response, UploadFile
from botocore.exceptions import ClientError

from . import db, exif, storage, vision
from .auth import User, require_admin, require_user

MAX_UPLOAD_BYTES = 25 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_schema()
    storage.ensure_bucket()
    yield


app = FastAPI(title="Serviço de visão", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/photos", status_code=201)
def upload_photo(file: UploadFile = File(...), admin: User = Depends(require_admin)):
    if file.content_type not in ("image/jpeg", "image/jpg"):
        raise HTTPException(415, "Envie o JPEG original da câmera (não PNG/print).")

    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Arquivo grande demais.")

    try:
        captured_at = exif.read_capture_time(data)
    except exif.MissingCaptureTime as exc:
        raise HTTPException(400, str(exc))

    key = f"{captured_at:%Y/%m/%d}/{uuid.uuid4()}.jpg"
    storage.put_photo(key, data, "image/jpeg")

    try:
        result = vision.analyze(data)
        row = db.insert_photo(
            object_key=key,
            captured_at=captured_at,
            detections=[d.as_json() for d in result.detections],
            ocr_text=result.ocr_text,
            uploaded_by=admin.email,
        )
    except Exception:
        storage.delete_photo(key)  # não deixa arquivo órfão
        raise

    return _serialize(row)


@app.get("/photos")
def list_photos(
    start: datetime = Query(alias="from"),
    end: datetime = Query(alias="to"),
    _user: User = Depends(require_user),
):
    start, end = _as_utc(start), _as_utc(end)
    if end < start:
        raise HTTPException(400, "'to' deve ser maior ou igual a 'from'.")
    return [_serialize(r) for r in db.list_photos(start, end)]


@app.get("/photos/{photo_id}/image")
def get_image(photo_id: uuid.UUID, _user: User = Depends(require_user)):
    row = db.get_photo(photo_id)
    if row is None:
        raise HTTPException(404, "Foto não encontrada.")
    try:
        body, content_type = storage.get_photo(row["object_key"])
    except ClientError:
        raise HTTPException(404, "Arquivo não encontrado no armazenamento.")
    return Response(content=body, media_type=content_type)


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _serialize(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "captured_at": row["captured_at"].astimezone(timezone.utc).isoformat(),
        "detections": row["detections"],
        "ocr_text": row["ocr_text"],
        "image_url": f"/api/photos/{row['id']}/image",
    }
