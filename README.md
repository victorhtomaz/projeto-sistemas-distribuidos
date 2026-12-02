# Sistemas Distribuídos — Autenticação e Monitoramento

Sistema distribuído de monitoramento voltado para agricultura, todo em contêineres Docker. É composto por um microsserviço de autenticação e autorização OAuth 2.0 / OpenID Connect (`AuthService`), um serviço de visão que analisa fotos com YOLOv8 e Tesseract (`VisionService`), um banco de série temporal InfluxDB (leituras do sensor), um armazenamento de fotos SeaweedFS, um banco PostgreSQL e uma aplicação web frontend (`Monitoramento`), orquestrados via Docker Compose.

---

## Como o sistema funciona

A arquitetura é dividida nos serviços abaixo, conectados na rede `app-network`. O Nginx do frontend é a única entrada do sistema:

1. **`postgres` (`postgres:18-alpine`)**
   - Armazena os dados de usuários, aplicações clientes, autorizações e tokens do OpenIddict no banco `auth_service` (porta padrão `5432`).
   - Possui também o banco separado `metadados` (schema `fotos`, usuário `metadados_app`), criado por `db/init/10-metadados.sh`, com a data/hora das fotos e o resultado do YOLO e do Tesseract.

2. **`auth-service` (`services/auth-service/AuthService`)**
   - Microsserviço em **.NET 10 (Minimal APIs)** com **OpenIddict**, **Entity Framework Core + PostgreSQL** e **BCrypt.Net**.
   - Na inicialização, aplica automaticamente as *migrations* no banco (`ApplyMigrationsAsync`), cadastra o cliente OAuth/OIDC `web-client` (`OpenIddictSeeder`) e cria o usuário administrador padrão (`AdminUserSeeder`).
   - Expõe endpoints de gestão de sessão (`/auth/register`, `/auth/login`, `/auth/logout`), protocolo OAuth 2.0 / OIDC (`/connect/authorize`, `/connect/token`, `/connect/revoke`, `/connect/userinfo`) e descoberta/chaves públicas (`/.well-known/openid-configuration`, `/.well-known/jwks`).
   - Escuta internamente nas portas `8080` (HTTP) e `8081` (HTTPS).

3. **`monitoramento` (`frontend/monitoramento`)**
   - Aplicação SPA em **Vite + Vanilla JS + Tailwind CSS + `oidc-client-ts`**, compilada e servida via **Nginx** na porta `80` (exposta no host na porta `3000` por padrão).
   - O Nginx realiza o fallback das rotas da SPA (`/`, `/login`, `/register`, `/callback`) e atua como proxy reverso para `/auth/`, `/connect/` e `/.well-known/` (encaminhadas para `AUTH_SERVICE_URL`, `https://auth-service:8081`) e para `/api/photos` (encaminhada para o `vision-service`, sem o prefixo `/api`, com limite de upload de 25 MB). Isso mantém a comunicação do navegador na mesma origem (`http://localhost:3000`).

4. **`influxdb` (`influxdb:2-alpine`)**
   - Banco de série temporal com as leituras do sensor de estufa: organização `ufrrj`, bucket `horticultura`, measurement `measurements` e campos `temperature` (°C), `humidity` (%), `pressure` (Pa) e `rssi`.
   - Exposto apenas no localhost (`127.0.0.1:8086`). Em desenvolvimento, `scripts/seed_influx.py` popula o bucket com leituras fictícias (uma a cada 10 minutos).

5. **`seaweedfs` (`chrislusf/seaweedfs`)**
   - Armazena os arquivos das fotos, via API S3 (`127.0.0.1:8333`), no bucket `fotos`.
   - Possui **duas credenciais**: `writer` (leitura e escrita) e `reader` (somente leitura). `scripts/test_s3.py` verifica as permissões.

6. **`vision-service` (`services/vision-service`)**
   - Microsserviço em **Python (FastAPI)** com **YOLOv8** (`ultralytics`), **Tesseract** (OCR em português), **boto3** (SeaweedFS) e **psycopg** (PostgreSQL).
   - O administrador envia o JPEG original da câmera; o serviço lê a data/hora da captura no EXIF, guarda o arquivo no SeaweedFS, usa o YOLOv8 para achar copos, vasos e vasos com planta e, **somente se achar o objeto**, usa o Tesseract para ler o texto escrito nele. O resultado fica guardado no banco `metadados`.
   - Valida o JWT do `AuthService` (via `/.well-known/jwks`) e separa os papéis: `admin` envia fotos; `admin` e `user` consultam.
   - Expõe `POST /photos`, `GET /photos?from=&to=` e `GET /photos/{id}/image`. O Nginx publica essas rotas em `/api/photos`.
   - Escuta internamente na porta `8000` (não exposta no host).

### Fluxo de autenticação (Authorization Code + PKCE)

1. Ao acessar `http://localhost:3000`, o frontend inicia o fluxo OAuth 2.0 / OIDC via `GET /connect/authorize`.
2. Se não houver o cookie de sessão temporária `.AuthService.Session`, o `AuthService` redireciona o navegador para `AUTH_LOGIN_URL` (`http://localhost:3000/login`).
3. O usuário informa as credenciais em `POST /auth/login`; o serviço valida a senha, emite o cookie de sessão e o navegador retorna a `/connect/authorize`.
4. O `AuthService` emite o `authorization_code` e redireciona para `http://localhost:3000/callback`.
5. O frontend troca o código pelos tokens (`access_token`, `id_token` e `refresh_token`) em `POST /connect/token` validando o PKCE.

Para mais detalhes sobre os endpoints e contratos, consulte [docs/auth-service.md](docs/auth-service.md).


### Fluxo de envio e consulta de fotos

1. O administrador faz login e envia o JPEG original da câmera em `POST /api/photos` com o `access_token` (`Authorization: Bearer ...`).
2. O `vision-service` valida o token e o papel `admin`, lê a data/hora do EXIF e grava o arquivo no SeaweedFS (credencial de escrita).
3. O YOLOv8 procura `cup`, `vase` e `potted plant`. Se encontrar, o Tesseract lê o texto de cada objeto.
4. A data/hora, as detecções e o texto lido são gravados no PostgreSQL (`metadados`). A análise roda **uma única vez**; a consulta não reprocessa.
5. O cliente (qualquer usuário autenticado) consulta `GET /api/photos?from=...&to=...` e baixa as imagens em `GET /api/photos/{id}/image` (o serviço lê o SeaweedFS com a credencial somente leitura).

Para mais detalhes sobre os endpoints e contratos, consulte [docs/vision-service.md](docs/vision-service.md).

---

## Pré-requisitos

- **Docker** e **Docker Compose**
- **.NET SDK 10** (ou **OpenSSL**) para gerar o certificado HTTPS de desenvolvimento

---

## Passo a passo para inicialização

### 1. Gerar o certificado HTTPS em `certs/`

O `auth-service` monta o diretório `./certs` em `/https:ro` e utiliza o certificado `/https/aspnetapp.pfx` no Kestrel (`AUTH_KESTREL_CERT_PATH`), protegido pela senha configurada em `AUTH_KESTREL_CERT_PASSWORD` (padrão: `dev-cert-password`).

Gere o arquivo `certs/aspnetapp.pfx` utilizando **uma** das opções abaixo a partir da raiz do repositório:

**Opção A — via .NET CLI:**
```bash
dotnet dev-certs https -ep ./certs/aspnetapp.pfx -p dev-cert-password
```

**Opção B — via OpenSSL:**
```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout ./certs/aspnetapp.key -out ./certs/aspnetapp.crt -days 365 -subj "/CN=localhost"
openssl pkcs12 -export -out ./certs/aspnetapp.pfx -inkey ./certs/aspnetapp.key -in ./certs/aspnetapp.crt -password pass:dev-cert-password
```

> **Nota para produção:** Quando `ASPNETCORE_ENVIRONMENT=Production`, além do certificado do Kestrel, o OpenIddict exige certificados PKCS#12 dedicados para assinatura e criptografia configurados via `OPENIDDICT_SIGNING_CERT_PATH`, `OPENIDDICT_SIGNING_CERT_PASSWORD`, `OPENIDDICT_ENCRYPTION_CERT_PATH` e `OPENIDDICT_ENCRYPTION_CERT_PASSWORD`.

### 2. Configurar as variáveis de ambiente

Crie o arquivo `.env` na raiz do projeto a partir do modelo `.env.example` (caso ainda não exista) e ajuste os valores se necessário:

```bash
cp .env.example .env
```

### 3. Subir os containers

Na raiz do repositório, execute:

```bash
docker compose up --build -d
```

> **Atenção:** o primeiro *build* é demorado, porque o `vision-service` instala o PyTorch (versão CPU) e baixa o modelo YOLO. Se o volume do PostgreSQL já existia antes do banco `metadados`, rode `docker compose down -v` (apaga os dados) para o script `db/init` criar o banco e as tabelas.

Após a inicialização, os serviços estarão disponíveis nos seguintes endereços:

- **Frontend (Monitoramento):** `http://localhost:3000`
- **AuthService (HTTP):** `http://localhost:8080`
- **AuthService (HTTPS):** `https://localhost:8081`
- **PostgreSQL:** `localhost:5432`
- **InfluxDB:** `http://localhost:8086` (somente localhost)
- **SeaweedFS (S3):** `http://localhost:8333` (somente localhost)
- **VisionService:** sem porta no host; acesse via `http://localhost:3000/api/photos`

**Credenciais iniciais do administrador (criadas automaticamente via seed):**
- **E-mail:** `admin@authservice.local` (definido por `ADMIN_SEED_EMAIL`)
- **Senha:** `AdminPassword123!` (definida por `ADMIN_SEED_PASSWORD`)

### 4. Testar o serviço de visão

1. **Permissões do SeaweedFS** (writer grava, reader só lê):

```bash
python3 -m venv /tmp/s3test && /tmp/s3test/bin/pip install -q boto3
/tmp/s3test/bin/python scripts/test_s3.py
```

2. **Dados fictícios no InfluxDB** (opcional, só para desenvolvimento):

```bash
python3 scripts/seed_influx.py --days 7
```

3. **Token de administrador:** abra `http://localhost:3000`, faça login com o administrador e, nas ferramentas de desenvolvedor do navegador, copie o `access_token` guardado em *Application → Local Storage* (chave `oidc.user:...`).

```bash
TOKEN="cole_o_access_token_aqui"
```

4. **Enviar, listar e baixar fotos** (use o JPEG original da câmera, com texto grande e escuro no objeto):

```bash
curl -H "Authorization: Bearer $TOKEN" -F "file=@foto.jpg;type=image/jpeg" http://localhost:3000/api/photos
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/photos?from=2026-11-01T00:00:00Z&to=2026-12-31T23:59:59Z"
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/photos/<id>/image -o foto-baixada.jpg
```

| Teste | Resultado esperado |
| :--- | :--- |
| Envio com token de `admin` | `201`, com `status: "concluida"`, `detections` e `ocr_text` |
| Envio com token de `user` | `403` |
| Envio sem token | `401` |
| Envio de PNG ou print | `415` |
| JPEG sem EXIF (ex.: WhatsApp) | `400` |
| Foto sem copo nem vaso | `201`, `detections: []` e `ocr_executed: false` |

5. **Testes automatizados** (sem Docker; YOLO, SeaweedFS e PostgreSQL simulados):

```bash
pip install fastapi python-multipart pillow "PyJWT[crypto]" boto3 "psycopg[binary]" httpx pytest
pytest tests
```

Em caso de erro, comece por `docker compose logs vision-service`.

### 5. Parar os containers

```bash
docker compose down
```

Para remover também o volume de dados do PostgreSQL:

```bash
docker compose down -v
```
