"""Leitura da data/hora de captura a partir do EXIF do JPEG original."""
from datetime import datetime, timezone
from io import BytesIO
from zoneinfo import ZoneInfo

from PIL import Image

from . import config

_EXIF_IFD = 0x8769          # bloco EXIF
_DATETIME_ORIGINAL = 36867  # DateTimeOriginal (momento do clique)
_DATETIME_DIGITIZED = 36868
_DATETIME = 306             # DateTime (fallback, bloco principal)


class MissingCaptureTime(ValueError):
    """A imagem não tem data/hora nos metadados (PNG, print, WhatsApp...)."""


def read_capture_time(data: bytes) -> datetime:
    """Devolve o instante da captura em UTC (datetime com tzinfo)."""
    try:
        img = Image.open(BytesIO(data))
        exif = img.getexif()
    except Exception as exc:  # arquivo que nem é imagem
        raise MissingCaptureTime("Arquivo não é uma imagem válida.") from exc

    raw = None
    ifd = exif.get_ifd(_EXIF_IFD)
    for tag in (_DATETIME_ORIGINAL, _DATETIME_DIGITIZED):
        raw = ifd.get(tag)
        if raw:
            break
    if not raw:
        raw = exif.get(_DATETIME)
    if not raw:
        raise MissingCaptureTime(
            "A foto não tem data/hora nos metadados. Envie o JPEG original da câmera."
        )

    try:
        naive = datetime.strptime(str(raw).strip(), "%Y:%m:%d %H:%M:%S")
    except ValueError as exc:
        raise MissingCaptureTime(f"Data/hora inválida no EXIF: {raw!r}") from exc

    return naive.replace(tzinfo=ZoneInfo(config.CAPTURE_TZ)).astimezone(timezone.utc)
