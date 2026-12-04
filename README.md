# Sistemas Distribuídos — Autenticação e Monitoramento

Sistema distribuído de monitoramento voltado para agricultura, todo em contêineres Docker. É composto por um microsserviço de autenticação e autorização OAuth 2.0 / OpenID Connect (`AuthService`), um serviço de visão que analisa fotos com YOLOv8 e Tesseract (`VisionService`), um serviço de leitura de sensores em Node.js + Fastify (`ReadingsService`), um banco de série temporal InfluxDB (leituras do sensor), um armazenamento de fotos SeaweedFS, um banco PostgreSQL e uma aplicação web frontend (`Monitoramento`), orquestrados via Docker Compose.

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
   - O Nginx realiza o fallback das rotas da SPA (`/`, `/login`, `/register`, `/callback`, `/fotos`, `/leituras`, `/conta`) e atua como proxy reverso para `/auth/`, `/connect/` e `/.well-known/` (encaminhadas para `AUTH_SERVICE_URL`, `https://auth-service:8081`), para `/api/photos` (encaminhada para o `vision-service`, sem o prefixo `/api`, com limite de upload de 25 MB) e para `/api/readings` (encaminhada para o `readings-service`, sem o prefixo `/api`). Isso mantém a comunicação do navegador na mesma origem (`http://localhost:3000`).
   - **Dashboard (`/`):** tela principal unificada com filtros de período (padrão de 7 dias) e sensor opcional, resumo dos sensores (última medição, mínimo, média e máximo) e galeria de fotos correlacionada com a **leitura mais próxima no horário (tolerância de ±10 min)**.
   - **Tela de fotos (`/fotos`):** o usuário escolhe um período (datas ou atalhos de 24 h, 7 e 30 dias) e vê as fotos com os objetos identificados e o texto lido; ao clicar, a foto abre ampliada com as caixas do YOLO. O formulário de envio de foto só aparece para o papel `admin`. As imagens são baixadas com o token (o navegador não envia `Authorization` em `<img>`) e exibidas a partir de um *object URL*.
   - **Tela de leituras (`/leituras`):** exibe resumo (última medição, mínimo, média e máximo), gráficos das quatro métricas (`temperature`, `humidity`, `pressure`, `rssi`) e tabela paginada com filtro de período, sensor opcional e agrupamento temporal.
   - **Conta (`/conta`):** dados do perfil, status e renovação da sessão ativa.

4. **`influxdb` (`influxdb:2-alpine`)**
   - Banco de série temporal com as leituras do sensor de estufa: organização `ufrrj`, bucket `horticultura`, measurement `measurements` e campos `temperature` (°C), `humidity` (%), `pressure` (Pa) e `rssi`.
   - Exposto apenas no localhost (`127.0.0.1:8086`). Em desenvolvimento, `scripts/seed_influx.py` popula o bucket com leituras fictícias (uma a cada 10 minutos).

5. **`seaweedfs` (`chrislusf/seaweedfs`)**
   - Armazena os arquivos das fotos, via API S3 (`127.0.0.1:8333`), no bucket `fotos`.
   - Possui **duas credenciais**, restritas ao bucket `fotos`: `writer` (leitura e escrita) e `reader` (somente leitura). Como elas não têm permissão de administrador, o **bucket é criado automaticamente** na inicialização do contêiner (`s3.bucket.create`, em segundo plano). O arquivo `s3.json` é gerado no próprio `command` do Compose, a partir do `.env`.
   - O *healthcheck* consulta o master (`http://127.0.0.1:9333/cluster/status`); o endereço usa `127.0.0.1` (e não `localhost`) para evitar a resolução para IPv6. `scripts/test_s3.py` verifica as permissões.

6. **`vision-service` (`services/vision-service`)**
   - Microsserviço em **Python (FastAPI)** com **YOLOv8** (`ultralytics`), **Tesseract** (OCR em português), **boto3** (SeaweedFS) e **psycopg** (PostgreSQL).
   - O administrador envia o JPEG original da câmera; o serviço lê a data/hora da captura no EXIF, guarda o arquivo no SeaweedFS, usa o YOLOv8 para achar copos, vasos e vasos com planta e, **somente se achar o objeto**, usa o Tesseract para ler o texto escrito nele. O resultado fica guardado no banco `metadados`.
   - Valida o JWT do `AuthService` (via `/.well-known/jwks`) e separa os papéis: `admin` envia fotos; `admin` e `user` consultam.
   - Expõe `POST /photos`, `GET /photos?from=&to=` e `GET /photos/{id}/image`. O Nginx publica essas rotas em `/api/photos`.
   - Escuta internamente na porta `8000` (não exposta no host).

7. **`readings-service` (`services/readings-service`)**
   - Microsserviço em **Node.js 22 (Fastify)** integrado ao **InfluxDB v2** via `@influxdata/influxdb-client` utilizando **token somente leitura** (configurado por `INFLUXDB_READ_TOKEN` ou provisionado automaticamente por `db/influx/10-readonly-token.sh` na inicialização do `influxdb`).
   - Valida o JWT do `AuthService` (via `/.well-known/jwks`), permitindo consulta a qualquer usuário autenticado (`admin` ou `user`).
   - Expõe `GET /readings?from=&to=&device=&window=` e `GET /health`. O Nginx publica a rota em `/api/readings`.
   - Escuta internamente na porta `8001` (não exposta no host). Para mais detalhes, consulte [docs/readings-service.md](docs/readings-service.md).

### Fluxo de autenticação (Authorization Code + PKCE)

1. Ao acessar `http://localhost:3000`, o frontend inicia o fluxo OAuth 2.0 / OIDC via `GET /connect/authorize`.
2. Se não houver o cookie de sessão temporária `.AuthService.Session`, o `AuthService` redireciona o navegador para `AUTH_LOGIN_URL` (`http://localhost:3000/login`).
3. O usuário informa as credenciais em `POST /auth/login`; o serviço valida a senha, emite o cookie de sessão e o navegador retorna a `/connect/authorize`.
4. O `AuthService` emite o `authorization_code` e redireciona para `http://localhost:3000/callback`.
5. O frontend troca o código pelos tokens (`access_token`, `id_token` e `refresh_token`) em `POST /connect/token` validando o PKCE.

Para mais detalhes sobre os endpoints e contratos, consulte [docs/auth-service.md](docs/auth-service.md).

### Fluxo de envio e consulta de fotos

1. O administrador faz login e envia o JPEG original da câmera, pelo formulário da tela `/fotos` (ou direto em `POST /api/photos` com o `access_token`, `Authorization: Bearer ...`).
2. O `vision-service` valida o token e o papel `admin`, lê a data/hora do EXIF e grava o arquivo no SeaweedFS (credencial de escrita).
3. O YOLOv8 procura `cup`, `vase` e `potted plant`. Se encontrar, o Tesseract lê o texto de cada objeto.
4. A data/hora, as detecções e o texto lido são gravados no PostgreSQL (`metadados`). A análise roda **uma única vez**; a consulta não reprocessa.
5. O cliente (qualquer usuário autenticado) escolhe o período na tela `/fotos`, que consulta `GET /api/photos?from=...&to=...` e baixa as imagens em `GET /api/photos/{id}/image` (o serviço lê o SeaweedFS com a credencial somente leitura).

Para mais detalhes sobre os endpoints e contratos, consulte [docs/vision-service.md](docs/vision-service.md).

---

## Pré-requisitos

- **Docker** e **Docker Compose**
- **.NET SDK 10** (ou **OpenSSL**) para gerar o certificado HTTPS de desenvolvimento
- **Python 3** (opcional), apenas para os scripts em `scripts/` (`test_s3.py` e `seed_influx.py`)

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
- **ReadingsService:** sem porta no host; acesse via `http://localhost:3000/api/readings`
- **Tela de fotos:** `http://localhost:3000/fotos` (também pelo botão **Ver fotos** no painel)
- **Tela de leituras:** `http://localhost:3000/leituras` (também pelo botão **Ver leituras** no painel)

**Credenciais iniciais do administrador (criadas automaticamente via seed):**
- **E-mail:** `admin@authservice.local` (definido por `ADMIN_SEED_EMAIL`)
- **Senha:** `AdminPassword123!` (definida por `ADMIN_SEED_PASSWORD`)

### 4. Testar o sistema

**1. Conferir os contêineres**

```bash
docker compose ps                    # todos Up; postgres, influxdb e seaweedfs "healthy"
docker compose logs vision-service   # deve terminar em "Application startup complete"
```

**2. Login e papéis**
- Entre em `http://localhost:3000` como administrador (`admin@authservice.local`). O **Perfil** deve aparecer como `admin`.
- Em uma janela anônima, crie uma conta em `/register` e entre. O perfil deve ser `user`.

**3. Fotos pela interface (`/fotos`)**

| Quem | O que fazer | Resultado esperado |
| :--- | :--- | :--- |
| `admin` | Enviar um JPEG original da câmera (com copo, vaso ou vaso com planta; texto grande e escuro) | "Foto enviada e analisada", e a foto aparece na lista com os objetos e o texto lido |
| `admin` | Clicar na foto | Abre ampliada, com as caixas do YOLO |
| `user` | Abrir `/fotos` | Vê as fotos, **sem** o formulário de envio |
| qualquer | Mudar o período e clicar em **Buscar** | A lista muda conforme as datas |

**4. Permissões do SeaweedFS**

```bash
python3 -m venv .venv-s3 && .venv-s3/bin/pip install -q boto3
.venv-s3/bin/python scripts/test_s3.py
```

Esperado: `writer` grava OK, `reader` lê OK e `reader` grava com `AccessDenied`.

**5. Dados fictícios no InfluxDB** (opcional, só para desenvolvimento)

```bash
python3 scripts/seed_influx.py --days 7
```

Veja os dados em `http://localhost:8086` (**Data Explorer**, bucket `horticultura`). Os dados da avaliação são os reais, do InfluxDB do professor.

**6. API pelo terminal** (equivale à interface; útil para o Bruno)

Copie o `access_token` nas ferramentas do navegador (*Application → Local Storage*, chave `oidc.user:...`):

```bash
TOKEN="cole_o_access_token_aqui"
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
| JPEG sem EXIF (ex.: foto do WhatsApp) | `400` |
| Foto sem copo nem vaso | `201`, `detections: []` e `ocr_executed: false` |
| Período com `to` anterior a `from` | `400` |

**7. Conferir os metadados no banco**

```bash
docker compose exec postgres psql -U metadados_app -d metadados -c "select f.capturada_em, a.status, a.ocr_executado, a.texto_ocr from fotos.fotos f join fotos.analises a on a.foto_id = f.id order by f.capturada_em;"
```

**8. Testes automatizados do serviço de visão** (sem Docker; YOLO, SeaweedFS e PostgreSQL simulados)

```bash
pip install fastapi python-multipart pillow "PyJWT[crypto]" boto3 "psycopg[binary]" httpx pytest
pytest tests
```

### 5. Parar os containers

```bash
docker compose down
```

Para remover também os volumes (**apaga** os dados do PostgreSQL, do InfluxDB e as fotos do SeaweedFS):

```bash
docker compose down -v
```

---

## Problemas comuns

| Sintoma | Causa provável e solução |
| :--- | :--- |
| `ports are not available ... 8080 ... address already in use` | Outro programa (por exemplo, o Tomcat) usa a porta. Pare-o ou mude `AUTH_SERVICE_PORT` no `.env`. Dentro da rede do Docker, a porta interna continua `8080`. |
| `seaweedfs is unhealthy` | Veja `docker compose logs seaweedfs`. O *healthcheck* tolera cerca de 2 minutos de partida (`retries` e `start_period`). |
| `NoSuchBucket` no `test_s3.py` | O bucket `fotos` ainda não foi criado. Ele é criado alguns segundos depois do início do `seaweedfs`; confira `docker compose logs seaweedfs`. |
| Erro de tabela `fotos.fotos` inexistente no `vision-service` | O Postgres já existia antes do banco `metadados`. Rode `docker compose down -v` (apaga os dados) e suba de novo. |
| `401` ao consultar ou enviar fotos | O `access_token` expirou. Copie outro, ou use a interface, que renova a sessão sozinha. |
| `403` ao enviar foto | O usuário não é `admin`. |
| `400` ao enviar foto | O JPEG não tem data/hora no EXIF. Envie o original da câmera, não print nem foto recebida pelo WhatsApp. |

---

## Estado atual e próximos passos

**Pronto:** autenticação (OAuth 2.0 / OIDC com papéis `admin` e `user`), infraestrutura de dados (InfluxDB com provisionamento de token somente leitura, SeaweedFS com credenciais separadas e PostgreSQL com banco de metadados), serviço de visão (EXIF, YOLOv8, Tesseract), serviço de leituras (`GET /api/readings` em Node.js + Fastify), Dashboard principal (`/`) com exibição da leitura mais próxima junto de cada foto (±10 min), e telas dedicadas de fotos (`/fotos`), leituras (`/leituras`) e conta (`/conta`).

**Pendente:**
- Coleção do Bruno com os testes da API.
- Ensaio em outro computador, a partir de um clone limpo do repositório.
