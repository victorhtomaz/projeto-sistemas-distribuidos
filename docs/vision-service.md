# Documentação do Serviço de Visão (`VisionService`)

Este documento descreve a arquitetura, os endpoints, os contratos de entrada e saída e o fluxo de processamento de fotos do microsserviço **VisionService**.

O serviço foi desenvolvido em **Python 3.12** com **FastAPI**, usando **Pillow** (leitura de EXIF), **YOLOv8** (`ultralytics`) para detecção de objetos, **Tesseract** (`pytesseract`) para OCR, **boto3** para o **SeaweedFS** (API S3) e **psycopg 3** para o **PostgreSQL**.

---

## Visão Geral e Configurações Relevantes

* **Responsabilidade:** receber as fotos enviadas pelos administradores, guardá-las, identificar copos, vasos e vasos com planta (YOLOv8), ler o texto escrito no objeto encontrado (Tesseract) e permitir a consulta por período.
* **URLs (Docker):**
  * Interna (rede `app-network`): `http://vision-service:8000`
  * Pública, via Nginx do frontend: `http://localhost:3000/api/photos...` (o Nginx remove o prefixo `/api` antes de encaminhar). A porta `8000` **não** é exposta no host.
* **Autenticação:** JWT emitido pelo `AuthService`. A assinatura é validada de forma *stateless* com as chaves públicas de `/.well-known/jwks` (algoritmos `RS256`/`ES256`). O serviço lê a claim `role` (`admin` ou `user`). O `audience` não é validado; o `issuer` só é validado se `AUTH_ISSUER` estiver definido.
* **Armazenamento da foto:** SeaweedFS (API S3), com **duas credenciais separadas** — `writer` (grava) e `reader` (só lê). O navegador nunca acessa o SeaweedFS diretamente: as imagens são entregues pelo próprio serviço.
* **Metadados:** PostgreSQL, banco `metadados`, schema `fotos` (separado do banco de usuários `auth_service`). Tabelas `fotos.fotos` e `fotos.analises`, criadas por `db/init/10-metadados.sh`.
* **Análise única:** a foto é analisada **uma vez**, logo após o envio, e o resultado fica guardado. A consulta por período apenas lê o banco (não reprocessa).
* **Regra do Tesseract:** o OCR **só roda quando o YOLO encontra** um dos objetos de interesse (`cup`, `vase`, `potted plant`, classes do conjunto COCO).
* **Modelo:** `yolov8n.pt` (pré-treinado, sem treino próprio), baixado durante o *build* da imagem. O modelo é carregado na primeira análise e reaproveitado nas seguintes (o primeiro envio após subir o contêiner é mais lento).
* **Idioma do OCR:** português (`lang='por'`; pacotes `tesseract-ocr` e `tesseract-ocr-por` instalados no `Dockerfile`).

### Variáveis de ambiente

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `S3_ENDPOINT` | `http://seaweedfs:8333` | Endereço da API S3 do SeaweedFS. |
| `S3_BUCKET` | `fotos` | Bucket das fotos. |
| `S3_WRITE_ACCESS_KEY` / `S3_WRITE_SECRET_KEY` | `writer-key` / `writer-secret` | Credencial de **escrita**. |
| `S3_READ_ACCESS_KEY` / `S3_READ_SECRET_KEY` | `reader-key` / `reader-secret` | Credencial de **leitura**. |
| `VISION_DATABASE_URL` | `postgresql://metadados_app:...@postgres:5432/metadados` | Conexão com o banco de metadados. |
| `AUTH_JWKS_URL` | `https://auth-service:8081/.well-known/jwks` | Chaves públicas do `AuthService`. |
| `AUTH_JWKS_VERIFY_TLS` | `true` (no Compose: `false`) | Verificação do certificado HTTPS do `AuthService`. Em desenvolvimento o certificado é autoassinado. |
| `AUTH_ISSUER` | *(vazio)* | Se definido, o `iss` do token é validado. |
| `ADMIN_ROLE_NAME` | `admin` | Valor da claim `role` que identifica administradores. O `AuthService` emite `admin` e `user` em minúsculas. |
| `YOLO_MODEL` | `yolov8n.pt` | Modelo do YOLO. |
| `YOLO_MIN_CONF` | `0.40` | Confiança mínima para aceitar uma detecção. |
| `OCR_LANG` | `por` | Idioma do Tesseract. |
| `CAPTURE_TZ` | `America/Sao_Paulo` | Fuso horário da câmera. O EXIF não guarda fuso, então a data/hora é interpretada neste fuso e convertida para UTC. |

No Compose, estas variáveis são montadas a partir das do `.env` (`SEAWEEDFS_*`, `METADADOS_*`, `ADMIN_ROLE_NAME`, `CAPTURE_TZ`, `AUTH_JWKS_VERIFY_TLS`).

---

## Diagrama do Fluxo de Envio e Análise de uma Foto

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant NG as Nginx
    participant VS as VisionService
    participant S3 as SeaweedFS
    participant DB as PostgreSQL (metadados)

    A->>NG: POST /api/photos (JPEG + Bearer)
    NG->>VS: POST /photos
    VS->>VS: Valida JWT (JWKS) e papel admin
    VS->>VS: Lê data/hora da captura (EXIF)
    VS->>S3: PUT objeto (credencial writer)
    VS->>DB: INSERT fotos.fotos + fotos.analises (processando)

    VS->>VS: YOLOv8 procura copo, vaso, vaso com planta
    alt YOLO encontrou objeto
        VS->>VS: Recorta cada objeto e roda o Tesseract (por)
    else Nada encontrado
        Note over VS: OCR não é executado
    end

    VS->>DB: UPDATE fotos.analises (concluida ou erro)
    VS-->>A: 201 Created (foto + análise)
```

---

## Diagrama de Estado da Análise

O campo `status` de `fotos.analises` percorre os estados abaixo (o estado `pendente` existe no schema, mas o serviço atual não o utiliza: a análise já nasce como `processando`):

```mermaid
stateDiagram-v2
    [*] --> Processando: foto gravada
    Processando --> Concluida: YOLO (e Tesseract, se aplicável) terminaram
    Processando --> Erro: exceção na análise
    Concluida --> [*]
    Erro --> [*]
```

---

## Mapa Resumido de Rotas

| Método | Rota (via Nginx) | Rota interna | Quem acessa | Descrição Resumida |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | *(não exposta)* | `/health` | Interno | Verifica se o serviço está em funcionamento. |
| `POST` | `/api/photos` | `/photos` | `admin` | Envia a foto, guarda e analisa (YOLO + Tesseract). |
| `GET` | `/api/photos` | `/photos` | `admin` ou `user` | Lista as fotos de um período com o que foi identificado. |
| `GET` | `/api/photos/{id}/image` | `/photos/{id}/image` | `admin` ou `user` | Devolve o arquivo da foto. |

Todas as rotas (exceto `/health`) exigem o cabeçalho `Authorization: Bearer <access_token>`.

---

## 1. Rota de Saúde

### `GET /health`

Verificação de disponibilidade. Acessível apenas dentro da rede do Docker.

* **Entradas:** Nenhuma.
* **Saídas:**
  * `200 OK` (`application/json`): `{ "status": "ok" }`

```bash
docker compose exec vision-service python -c "import urllib.request; print(urllib.request.urlopen('http://localhost:8000/health').read())"
```

---

## 2. Rotas de Fotos (`/photos`)

### `POST /photos`

Recebe uma foto, lê a data/hora da captura nos metadados, guarda o arquivo no SeaweedFS, registra no PostgreSQL e executa a análise (YOLO e, se achar o objeto, Tesseract).

#### Entradas

* **Autorização:** Bearer token de usuário com `role = admin`.
* **Content-Type:** `multipart/form-data`
* **Campo:**

| Campo | Tipo | Obrigatório | Regras de Validação | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `file` | arquivo | Sim | `Content-Type` `image/jpeg`; até 25 MB; precisa ter data/hora no EXIF | JPEG **original da câmera**. Capturas de tela, conversões para PNG e fotos enviadas como imagem pelo WhatsApp costumam perder o EXIF e são rejeitadas. |

```bash
curl -H "Authorization: Bearer $TOKEN" \
     -F "file=@foto.jpg;type=image/jpeg" \
     http://localhost:3000/api/photos
```

#### Saídas

* `201 Created` (`application/json`): foto registrada, com o resultado da análise.

```json
{
  "id": "0b5d3c3e-9f6b-4c1e-8d7a-2f3a1c9e5b10",
  "captured_at": "2026-11-16T22:00:00+00:00",
  "status": "concluida",
  "detections": [
    { "classe": "cup", "confianca": 0.912, "bbox": [120, 80, 410, 520], "texto": "Rega às 8h" }
  ],
  "ocr_executed": true,
  "ocr_text": "Rega às 8h",
  "error": null,
  "image_url": "/api/photos/0b5d3c3e-9f6b-4c1e-8d7a-2f3a1c9e5b10/image"
}
```

| Campo | Descrição |
| :--- | :--- |
| `captured_at` | Instante da captura em **UTC** (ISO 8601). |
| `status` | `concluida` ou `erro`. |
| `detections` | Lista de objetos encontrados: `classe` (`cup`, `vase` ou `potted plant`), `confianca` (0 a 1), `bbox` (`[x1, y1, x2, y2]` em pixels) e `texto` (OCR do recorte, ou `null`). |
| `ocr_executed` | `true` somente se o YOLO encontrou objeto e o OCR rodou. |
| `ocr_text` | Texto lido em todos os objetos, separado por quebra de linha (ou `null`). |
| `error` | Mensagem de erro quando `status = "erro"`. |
| `image_url` | Caminho para baixar a imagem (via Nginx). |

* **Erros:**

| Código | Quando acontece |
| :--- | :--- |
| `400 Bad Request` | A foto não tem data/hora no EXIF, a data é inválida ou o arquivo não é uma imagem. |
| `401 Unauthorized` | Token ausente, inválido ou expirado. |
| `403 Forbidden` | Token válido, mas o usuário não é administrador. |
| `413 Payload Too Large` | Arquivo acima de 25 MB (o Nginx também limita o corpo a 25 MB). |
| `415 Unsupported Media Type` | O `Content-Type` do arquivo não é `image/jpeg`. |
| `422 Unprocessable Entity` | Campo `file` ausente. |

> **Falhas parciais:** o arquivo é gravado primeiro. Se o registro no banco falhar, o arquivo é apagado do SeaweedFS (sem arquivo órfão). Se a **análise** falhar, a foto continua guardada e a resposta é `201` com `status = "erro"` e a mensagem em `error`.

---

### `GET /photos`

Lista as fotos cuja data/hora de captura está dentro do período informado, ordenadas da mais antiga para a mais recente.

#### Entradas

* **Autorização:** Bearer token de qualquer usuário autenticado.
* **Query string:**

| Parâmetro | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `from` | `datetime` (ISO 8601) | Sim | Início do período (inclusivo). Sem fuso, é tratado como UTC. |
| `to` | `datetime` (ISO 8601) | Sim | Fim do período (inclusivo). Deve ser maior ou igual a `from`. |

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/photos?from=2026-11-16T00:00:00Z&to=2026-11-17T00:00:00Z"
```

#### Saídas

* `200 OK` (`application/json`): lista com o mesmo formato do `POST /photos` (lista vazia se não houver fotos no período).
* **Erros:** `400` (`to` anterior a `from`), `401`, `422` (parâmetro ausente ou data inválida).

---

### `GET /photos/{id}/image`

Devolve o arquivo da foto. O serviço busca o objeto no SeaweedFS com a credencial **somente leitura**.

#### Entradas

* **Autorização:** Bearer token de qualquer usuário autenticado.
* **Path:** `id` — identificador (UUID) da foto.

#### Saídas

* `200 OK` (`image/jpeg`): bytes da imagem.
* **Erros:** `401`, `404` (foto não cadastrada ou arquivo ausente no armazenamento), `422` (`id` não é um UUID).

---

## 3. Pipeline de Processamento

1. **Validação:** `Content-Type` JPEG e tamanho máximo de 25 MB.
2. **EXIF:** lê `DateTimeOriginal` (com *fallback* para `DateTimeDigitized` e `DateTime`). Interpreta no fuso `CAPTURE_TZ` e converte para UTC.
3. **Armazenamento:** grava o arquivo no SeaweedFS com a chave `AAAA/MM/DD/<uuid>.jpg` (data em UTC) usando a credencial `writer`.
4. **Registro:** insere a linha em `fotos.fotos` e abre uma linha em `fotos.analises` com `status = 'processando'`, na mesma transação.
5. **YOLOv8:** respeita a orientação da câmera (EXIF) e detecta objetos. Mantém apenas `cup`, `vase` e `potted plant` com confiança maior ou igual a `YOLO_MIN_CONF`.
6. **Tesseract:** para cada objeto encontrado, recorta a caixa, converte para escala de cinza com autocontraste e lê o texto em português. Texto vazio vira `null`.
7. **Resultado:** atualiza `fotos.analises` com `deteccoes`, `ocr_executado`, `texto_ocr`, `duracao_ms` e `status` (`concluida` ou `erro`).

---

## 4. Modelo de Dados (`fotos`)

| Tabela | Principais colunas |
| :--- | :--- |
| `fotos.fotos` | `id` (UUID), `bucket`, `objeto_chave`, `capturada_em` (`timestamptz`), `enviada_em`, `content_type`, `tamanho_bytes`. Única por (`bucket`, `objeto_chave`). |
| `fotos.analises` | `id`, `foto_id` (FK para `fotos.fotos`, `ON DELETE CASCADE`), `status` (`pendente`, `processando`, `concluida`, `erro`), `deteccoes` (JSONB `[{classe, confianca, bbox, texto}]`), `ocr_executado`, `texto_ocr`, `modelo`, `erro`, `duracao_ms`, `processada_em`. |

O índice em `fotos.fotos (capturada_em DESC)` atende à consulta por período. Quando uma foto tem mais de uma análise (reprocessamento), a consulta usa a **mais recente**. As comparações entre fotos (variação, diferenças) **não são guardadas**: dependem do período escolhido e são calculadas na hora da consulta.

---

## 5. Estrutura do Código

```
services/vision-service/
├── Dockerfile            # Tesseract + português, PyTorch CPU, modelo YOLO no build
├── requirements.txt
└── app/
    ├── main.py           # rotas FastAPI
    ├── auth.py           # validação do JWT (JWKS) e papéis
    ├── config.py         # variáveis de ambiente
    ├── exif.py           # data/hora de captura
    ├── vision.py         # YOLOv8 + Tesseract
    ├── storage.py        # SeaweedFS (S3), credenciais writer/reader
    └── db.py             # PostgreSQL (schema fotos)
```

---

## 6. Testes

Os testes em `tests/test_service.py` rodam sem Docker (JWT com chave RSA local; SeaweedFS, PostgreSQL e YOLO simulados) e cobrem EXIF/UTC, 401/403/400/415, fluxo completo de envio e consulta, período inválido e falha na análise.

```bash
pip install fastapi python-multipart pillow "PyJWT[crypto]" boto3 "psycopg[binary]" httpx pytest
pytest tests
```

O teste de ponta a ponta (YOLO, Tesseract, SeaweedFS e PostgreSQL reais) é feito subindo o Compose e usando o `curl` ou o Bruno, como descrito no `README.md`.
