"""SeaweedFS via API S3, com duas credenciais separadas: escrita e leitura."""
import logging

import boto3
from botocore.client import Config
from botocore.exceptions import ClientError

from . import config


def _client(access_key: str, secret_key: str):
    return boto3.client(
        "s3",
        endpoint_url=config.S3_ENDPOINT,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="us-east-1",
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


log = logging.getLogger(__name__)

_writer = None
_reader = None


def writer():
    global _writer
    if _writer is None:
        _writer = _client(config.S3_WRITE_ACCESS_KEY, config.S3_WRITE_SECRET_KEY)
    return _writer


def reader():
    global _reader
    if _reader is None:
        _reader = _client(config.S3_READ_ACCESS_KEY, config.S3_READ_SECRET_KEY)
    return _reader


def ensure_bucket() -> None:
    """Tenta garantir o bucket. As credenciais do SeaweedFS são restritas ao bucket
    (sem Admin), então criar pode ser negado: nesse caso só avisamos e seguimos;
    o primeiro upload mostra se o bucket realmente funciona."""
    try:
        writer().head_bucket(Bucket=config.S3_BUCKET)
        return
    except ClientError:
        pass
    try:
        writer().create_bucket(Bucket=config.S3_BUCKET)
    except ClientError as exc:
        log.warning("Não consegui criar o bucket '%s': %s", config.S3_BUCKET, exc)


def put_photo(key: str, data: bytes, content_type: str) -> None:
    writer().put_object(
        Bucket=config.S3_BUCKET, Key=key, Body=data, ContentType=content_type
    )


def delete_photo(key: str) -> None:
    writer().delete_object(Bucket=config.S3_BUCKET, Key=key)


def get_photo(key: str) -> tuple[bytes, str]:
    obj = reader().get_object(Bucket=config.S3_BUCKET, Key=key)
    return obj["Body"].read(), obj.get("ContentType", "image/jpeg")
