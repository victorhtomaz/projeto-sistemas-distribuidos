# Documentação do Serviço de Leituras (`ReadingsService`)

Este documento descreve a arquitetura, as variáveis de ambiente, o provisionamento do token somente leitura e os contratos HTTP do microsserviço **ReadingsService**.

O serviço foi desenvolvido em **Node.js 22 (ES Modules)** com **Fastify**, usando **`@influxdata/influxdb-client`** para consultar o **InfluxDB v2** via Flux e **`jose`** para validação *stateless* de tokens JWT emitidos pelo `AuthService`.

---

## Visão Geral e Configurações Relevantes

* **Responsabilidade:** expor as leituras históricas dos sensores de estufa (`temperature`, `humidity`, `pressure` e `rssi`) armazenadas no InfluxDB v2 por período, com filtro opcional por dispositivo (`device`) e agrupamento temporal opcional (`window`).
* **URLs (Docker):**
  * Interna (rede `app-network`): `http://readings-service:8001`
  * Pública, via Nginx do frontend: `http://localhost:3000/api/readings` (o Nginx remove o prefixo `/api` antes de encaminhar). A porta `8001` **não** é exposta no host.
* **Autenticação:** JWT emitido pelo `AuthService`, validado via `/.well-known/jwks` (`RS256`/`ES256`) com cache em memória e recarga automática em caso de rotação de chaves (`kid`). Qualquer usuário autenticado (`admin` ou `user`) pode consultar.
* **Menor privilégio (InfluxDB):** o serviço usa exclusivamente um **token somente leitura** restrito ao bucket configurado (`horticultura`).
  * Se `INFLUXDB_READ_TOKEN` estiver definido no `.env`, ele é utilizado diretamente (ideal para apontar para um InfluxDB externo).
  * Caso `INFLUXDB_READ_TOKEN` esteja vazio, o script `db/influx/10-readonly-token.sh` cria automaticamente o token somente leitura na inicialização do contêiner `influxdb` e o grava em `/tokens/read-token` (volume compartilhado montado como `:ro` no `readings-service`).

### Variáveis de ambiente

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `PORT` | `8001` | Porta HTTP interna do Fastify. |
| `HOST` | `0.0.0.0` | Interface de escuta do servidor. |
| `LOG_LEVEL` | `info` | Nível de log do Fastify (`debug`, `info`, `warn`, `error`, `silent`). |
| `INFLUXDB_URL` | `http://influxdb:8086` | URL da API HTTP do InfluxDB v2. |
| `INFLUXDB_ORG` | `ufrrj` | Organização no InfluxDB. |
| `INFLUXDB_BUCKET` | `horticultura` | Bucket consultado. |
| `INFLUXDB_MEASUREMENT` | `measurements` | Measurement dos sensores. |
| `INFLUXDB_READ_TOKEN` | *(vazio)* | Token somente leitura (prioritário quando definido). |
| `INFLUXDB_READ_TOKEN_FILE` | `/tokens/read-token` | Arquivo de fallback contendo o token somente leitura gerado no init do `influxdb`. |
| `INFLUXDB_TIMEOUT_MS` | `10000` | Timeout das consultas ao InfluxDB (ms). |
| `AUTH_JWKS_URL` | `https://auth-service:8081/.well-known/jwks` | Endpoint JWKS do `AuthService`. |
| `AUTH_JWKS_VERIFY_TLS` | `true` (no Compose: `false`) | Verifica o certificado HTTPS do `AuthService`. |
| `AUTH_ISSUER` | *(vazio)* | Se definido, valida a claim `iss` do JWT. |

---

## Mapa Resumido de Rotas

| Método | Rota (via Nginx) | Rota interna | Quem acessa | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | *(não exposta)* | `/health` | Interno | Verificação de saúde (`{ "status": "ok" }`). |
| `GET` | `/api/readings` | `/readings` | `admin` ou `user` | Consulta leituras de sensores por período. |

---

## `GET /readings` (`GET /api/readings`)

### Entradas

* **Autorização:** `Authorization: Bearer <access_token>`.
* **Query string:**

| Parâmetro | Tipo | Obrigatório | Validação | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `from` | `datetime` (ISO 8601) | Sim | Data/hora válida (sem fuso = UTC) | Início do período (inclusivo). |
| `to` | `datetime` (ISO 8601) | Sim | Maior ou igual a `from` | Fim do período (inclusivo). |
| `device` | `string` | Não | `/^[a-zA-Z0-9._:-]{1,64}$/` | Filtra pela tag `device` (quando presente). |
| `window` | `duration` | Não | `/^[1-9]\d{0,3}(s\|m\|h\|d)$/` | Janela para agregação por média (`aggregateWindow`, ex.: `10m`, `1h`, `6h`, `1d`). |

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&window=1h"
```

### Saídas

* `200 OK` (`application/json`):

```json
{
  "from": "2026-12-01T00:00:00.000Z",
  "to": "2026-12-02T00:00:00.000Z",
  "window": "1h",
  "count": 24,
  "readings": [
    {
      "timestamp": "2026-12-01T00:00:00.000Z",
      "device": "sensor-01",
      "temperature": 23.45,
      "humidity": 68.12,
      "pressure": 101325.4,
      "rssi": -62
    }
  ]
}
```

* **Erros:** `400` (parâmetros ausentes, formato inválido ou `to < from`), `401` (token ausente, inválido ou expirado), `502` (falha de comunicação com o InfluxDB).

---

## Estrutura do Código

```text
services/readings-service/
├── Dockerfile
├── package.json
├── src/
│   ├── index.js                         # Inicialização e graceful shutdown
│   ├── app.js                           # Factory do Fastify com injeção de dependências
│   ├── config/env.js                    # Leitura e validação de ambiente / token read-only
│   ├── auth/
│   │   ├── jwks-provider.js             # createRemoteJWKSet (jose) + undici Agent
│   │   ├── token-verifier.js            # Validação JWT (RS256/ES256)
│   │   └── auth-hook.js                 # Hook onRequest do Fastify
│   ├── domain/
│   │   ├── errors.js                    # Hierarquia de erros HTTP/domínio
│   │   └── query-validator.js           # JSON Schema (Ajv/Fastify) e normalização UTC
│   ├── influx/
│   │   ├── flux-query-builder.js        # Construção segura de queries Flux
│   │   ├── reading-mapper.js            # Mapeamento de linhas InfluxDB -> DTO JSON
│   │   └── influx-readings-repository.js# Integração com @influxdata/influxdb-client
│   └── routes/
│       ├── health-route.js
│       └── readings-route.js
└── test/                                # Testes automatizados (node --test)
```

---

## Testes

```bash
cd services/readings-service
npm test
```
