"""Validação do JWT emitido pelo AuthService (assinatura via JWKS)."""
import ssl

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from . import config

_bearer = HTTPBearer(auto_error=False)
_jwks: PyJWKClient | None = None


def _jwks_client() -> PyJWKClient:
    global _jwks
    if _jwks is None:
        ctx = None
        if not config.JWKS_VERIFY_TLS:  # só para dev (certificado autoassinado)
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        _jwks = PyJWKClient(config.JWKS_URL, cache_keys=True, ssl_context=ctx)
    return _jwks


def _decode(token: str) -> dict:
    key = _jwks_client().get_signing_key_from_jwt(token).key
    return jwt.decode(
        token,
        key,
        algorithms=["RS256", "ES256"],
        issuer=config.JWT_ISSUER,
        options={
            "verify_aud": False,                       # sem audience fixa no AuthService
            "verify_iss": config.JWT_ISSUER is not None,
        },
    )


def _roles(claims: dict) -> set[str]:
    raw = claims.get("role", claims.get("roles", []))
    return {raw} if isinstance(raw, str) else set(raw)


class User:
    def __init__(self, claims: dict):
        self.id = claims.get("sub", "")
        self.email = claims.get("email") or claims.get("name") or self.id
        self.roles = _roles(claims)

    @property
    def is_admin(self) -> bool:
        return config.ADMIN_ROLE in self.roles


def require_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token ausente.")
    try:
        return User(_decode(creds.credentials))
    except jwt.PyJWTError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Token inválido: {exc}")


def require_admin(user: User = Depends(require_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Apenas administradores.")
    return user
