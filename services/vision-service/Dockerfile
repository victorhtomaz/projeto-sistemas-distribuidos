FROM python:3.12-slim

# Tesseract + idioma português (o pytesseract só CHAMA o programa),
# e libs que o OpenCV (usado pelo ultralytics) exige.
RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr tesseract-ocr-por libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv

# PyTorch versão CPU (a padrão traz CUDA e a imagem fica gigante)
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Baixa o modelo no build, para o contêiner não depender de internet ao subir
RUN python -c "from ultralytics import YOLO; YOLO('yolov8n.pt')"

COPY app ./app

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
