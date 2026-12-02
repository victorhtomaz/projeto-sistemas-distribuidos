"""Pipeline de visão: YOLOv8 acha o objeto; só então o Tesseract lê o texto."""
from dataclasses import dataclass, field
from io import BytesIO

import pytesseract
from PIL import Image, ImageOps

from . import config

_model = None


def _get_model():
    """Carrega o YOLO uma única vez (é lento) e reaproveita nas próximas fotos."""
    global _model
    if _model is None:
        from ultralytics import YOLO

        _model = YOLO(config.YOLO_MODEL)
    return _model


@dataclass
class Detection:
    label: str
    confidence: float
    box: tuple[int, int, int, int]  # x1, y1, x2, y2
    text: str | None = None

    def as_json(self) -> dict:
        return {
            "classe": self.label,
            "confianca": round(self.confidence, 3),
            "bbox": list(self.box),
            "texto": self.text,
        }


@dataclass
class VisionResult:
    detections: list[Detection] = field(default_factory=list)

    @property
    def ocr_text(self) -> str | None:
        """Texto lido, juntando o de todos os objetos (ou None se nada foi lido)."""
        texts = [d.text for d in self.detections if d.text]
        return "\n".join(texts) if texts else None


def _clean(text: str) -> str:
    return " ".join(text.split())


def read_text(crop: Image.Image) -> str:
    """OCR em português. Escala de cinza + autocontraste ajudam bastante."""
    gray = ImageOps.autocontrast(ImageOps.grayscale(crop))
    return _clean(pytesseract.image_to_string(gray, lang=config.OCR_LANG))


def analyze(data: bytes) -> VisionResult:
    # exif_transpose: respeita a orientação da câmera (foto "em pé")
    image = ImageOps.exif_transpose(Image.open(BytesIO(data))).convert("RGB")

    model = _get_model()
    result = model(image, verbose=False)[0]

    found: list[Detection] = []
    for box in result.boxes:
        label = model.names[int(box.cls)]
        conf = float(box.conf)
        if label not in config.TARGET_CLASSES or conf < config.YOLO_MIN_CONF:
            continue  # ignora o que não é copo/vaso/vaso com planta
        x1, y1, x2, y2 = (int(v) for v in box.xyxy[0].tolist())
        found.append(Detection(label, conf, (x1, y1, x2, y2)))

    # Regra do professor: o Tesseract só roda quando o YOLO encontrou o objeto.
    for det in found:
        crop = image.crop(det.box)
        text = read_text(crop)
        det.text = text or None

    return VisionResult(found)
