#!/usr/bin/env python3
"""Testa as permissões do SeaweedFS (writer grava, reader só lê).

Uso:
    python3 -m venv /tmp/s3test && /tmp/s3test/bin/pip install -q boto3
    /tmp/s3test/bin/python test_s3.py
Lê as chaves do .env da pasta atual.
"""
import os
from pathlib import Path

import boto3
from botocore.client import Config
from botocore.exceptions import ClientError


def load_dotenv(path=".env"):
    p = Path(path)
    if not p.is_file():
        return
    for raw in p.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_dotenv()
URL = os.getenv("S3_URL", f"http://localhost:{os.getenv('SEAWEEDFS_S3_PORT', '8333')}")
BUCKET = os.getenv("SEAWEEDFS_BUCKET", "fotos")


def client(access, secret):
    return boto3.client(
        "s3",
        endpoint_url=URL,
        aws_access_key_id=access,
        aws_secret_access_key=secret,
        region_name="us-east-1",
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


writer = client(os.environ["SEAWEEDFS_WRITER_ACCESS_KEY"], os.environ["SEAWEEDFS_WRITER_SECRET_KEY"])
reader = client(os.environ["SEAWEEDFS_READER_ACCESS_KEY"], os.environ["SEAWEEDFS_READER_SECRET_KEY"])


def run(nome, fn):
    try:
        fn()
        print(f"{nome}: OK")
    except ClientError as e:
        code = e.response["Error"]["Code"]
        print(f"{nome}: ERRO {code}")


run("1) writer grava ", lambda: writer.put_object(Bucket=BUCKET, Key="teste.jpg", Body=b"teste"))
run("2) reader lê    ", lambda: reader.get_object(Bucket=BUCKET, Key="teste.jpg")["Body"].read())
print("   (esperado no 3: AccessDenied)")
run("3) reader grava ", lambda: reader.put_object(Bucket=BUCKET, Key="teste2.jpg", Body=b"x"))