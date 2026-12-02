"""Configuração lida do ambiente (.env). Nada de segredo no código."""
import os


def _env(name: str, default: str | None = None) -> str:
    value = os.environ.get(name, default)
    if value is None:
        raise RuntimeError(f"Variável de ambiente obrigatória ausente: {name}")
    return value


# --- SeaweedFS (API S3) -------------------------------------------------
S3_ENDPOINT = _env("S3_ENDPOINT", "http://seaweedfs:8333")
S3_BUCKET = _env("S3_BUCKET", "fotos")
S3_WRITE_ACCESS_KEY = _env("S3_WRITE_ACCESS_KEY", "writer-key")
S3_WRITE_SECRET_KEY = _env("S3_WRITE_SECRET_KEY", "writer-secret")
S3_READ_ACCESS_KEY = _env("S3_READ_ACCESS_KEY", "reader-key")
S3_READ_SECRET_KEY = _env("S3_READ_SECRET_KEY", "reader-secret")

# --- PostgreSQL (banco `metadados`, schema `fotos`; separado do de usuários) ---
DATABASE_URL = _env(
    "VISION_DATABASE_URL",
    "postgresql://metadados_app:MetadadosSenhaForte123@postgres:5432/metadados",
)

# --- Autenticação (JWT emitido pelo AuthService) ------------------------
JWKS_URL = _env("AUTH_JWKS_URL", "https://auth-service:8081/.well-known/jwks")
JWT_ISSUER = os.environ.get("AUTH_ISSUER")  # opcional: se definido, valida o 'iss'
ADMIN_ROLE = _env("ADMIN_ROLE_NAME", "admin")  # o AuthService emite "admin" / "user" (minúsculas)
# Em dev o AuthService usa certificado autoassinado. Em produção, deixe true.
JWKS_VERIFY_TLS = _env("AUTH_JWKS_VERIFY_TLS", "true").lower() == "true"

# --- Visão --------------------------------------------------------------
YOLO_MODEL = _env("YOLO_MODEL", "yolov8n.pt")
YOLO_MIN_CONF = float(_env("YOLO_MIN_CONF", "0.40"))
OCR_LANG = _env("OCR_LANG", "por")
# Classes do COCO que interessam (copo, vaso, vaso com planta)
TARGET_CLASSES = {"cup", "vase", "potted plant"}

# --- EXIF ---------------------------------------------------------------
# O EXIF não guarda fuso. Dizemos em que fuso a câmera estava e convertemos p/ UTC.
CAPTURE_TZ = _env("CAPTURE_TZ", "America/Sao_Paulo")
