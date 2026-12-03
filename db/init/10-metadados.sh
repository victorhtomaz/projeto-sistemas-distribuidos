#!/bin/sh

set -eu

DB_ADMIN="${POSTGRES_USER:-postgres}"
META_DB="${METADADOS_DB_NAME:-metadados}"
META_USER="${METADADOS_DB_USER:-metadados_app}"
META_PASS="${METADADOS_DB_PASSWORD:?defina METADADOS_DB_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$DB_ADMIN" --dbname postgres \
     -v meta_db="$META_DB" -v meta_user="$META_USER" -v meta_pass="$META_PASS" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'meta_user')
 WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'meta_user') \gexec
SELECT format('ALTER ROLE %I PASSWORD %L', :'meta_user', :'meta_pass') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'meta_db', :'meta_user')
 WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'meta_db') \gexec
SQL

# Schema e tabelas, já dentro do banco de metadados
psql -v ON_ERROR_STOP=1 --username "$DB_ADMIN" --dbname "$META_DB" \
     -v meta_user="$META_USER" <<'SQL'
CREATE SCHEMA IF NOT EXISTS fotos AUTHORIZATION :"meta_user";

-- Uma linha por foto guardada no SeaweedFS
CREATE TABLE IF NOT EXISTS fotos.fotos (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket         text        NOT NULL DEFAULT 'fotos',
    objeto_chave   text        NOT NULL,            -- chave do objeto no S3
    capturada_em   timestamptz NOT NULL,            -- data/hora da captura
    enviada_em     timestamptz NOT NULL DEFAULT now(),
    content_type   text,
    tamanho_bytes  bigint,
    UNIQUE (bucket, objeto_chave)
);

-- Resultado do processamento de IA (uma foto pode ser reprocessada)
CREATE TABLE IF NOT EXISTS fotos.analises (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    foto_id           uuid        NOT NULL REFERENCES fotos.fotos (id) ON DELETE CASCADE,
    status            text        NOT NULL DEFAULT 'pendente'
                      CHECK (status IN ('pendente', 'processando', 'concluida', 'erro')),
    deteccoes         jsonb       NOT NULL DEFAULT '[]', -- [{classe, confianca, bbox}]
    ocr_executado     boolean     NOT NULL DEFAULT false, -- só vira true se o YOLO achou objeto
    texto_ocr         text,
    modelo            text,
    erro              text,
    duracao_ms        integer,
    processada_em     timestamptz,
    criada_em         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fotos_capturada_em ON fotos.fotos (capturada_em DESC);
CREATE INDEX IF NOT EXISTS idx_analises_foto_id   ON fotos.analises (foto_id);
CREATE INDEX IF NOT EXISTS idx_analises_status    ON fotos.analises (status);

ALTER TABLE fotos.fotos    OWNER TO :"meta_user";
ALTER TABLE fotos.analises OWNER TO :"meta_user";
SQL

echo "Banco '$META_DB' pronto (schema fotos, usuário '$META_USER')."
