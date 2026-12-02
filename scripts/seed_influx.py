#!/usr/bin/env python3

import argparse
import math
import os
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

STEP = 600  # 10 minutos, em segundos
BATCH = 5000  # linhas por requisição


def load_dotenv(path=".env"):
    """Carrega o .env (se existir) sem sobrescrever variáveis já exportadas."""
    p = Path(path)
    if not p.is_file():
        return
    for raw in p.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def reading(ts):
    """Gera uma leitura plausível para o timestamp (segundos)."""
    rnd = random.Random(ts)  # determinístico por timestamp
    hour = datetime.fromtimestamp(ts).hour + datetime.fromtimestamp(ts).minute / 60
    daily = math.sin(2 * math.pi * (hour - 9) / 24)  # pico às ~15h
    slow = math.sin(2 * math.pi * ts / (5 * 86400))  # oscilação de ~5 dias

    temperature = 24 + 6 * daily + 1.5 * slow + rnd.gauss(0, 0.3)
    humidity = min(100.0, max(20.0, 70 - 20 * daily - 3 * slow + rnd.gauss(0, 1.0)))
    pressure = 101325 + 400 * slow + rnd.gauss(0, 25)
    rssi = int(min(-40, max(-95, rnd.gauss(-62, 6))))
    return temperature, humidity, pressure, rssi


def line(ts, device):
    t, h, p, r = reading(ts)
    tag = f",device={device}" if device else ""
    return (
        f"measurements{tag} "
        f"temperature={t:.2f},humidity={h:.2f},pressure={p:.1f},rssi={r}i {ts}"
    )


def post(url, org, bucket, token, lines):
    endpoint = f"{url}/api/v2/write?org={org}&bucket={bucket}&precision=s"
    req = urllib.request.Request(
        endpoint,
        data="\n".join(lines).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Token {token}",
            "Content-Type": "text/plain; charset=utf-8",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        if resp.status != 204:
            raise RuntimeError(f"Resposta inesperada: HTTP {resp.status}")


def main():
    load_dotenv()
    ap = argparse.ArgumentParser(description="Popula o InfluxDB com leituras simuladas.")
    ap.add_argument("--days", type=int, default=30, help="quantos dias para trás (padrão: 30)")
    ap.add_argument("--device", default="sensor-01", help='tag "device" (vazio = sem tag)')
    ap.add_argument("--url", default=os.getenv("INFLUX_URL", "http://localhost:8086"))
    ap.add_argument("--org", default=os.getenv("INFLUXDB_ORG", "ufrrj"))
    ap.add_argument("--bucket", default=os.getenv("INFLUXDB_BUCKET", "horticultura"))
    ap.add_argument("--token", default=os.getenv("INFLUXDB_ADMIN_TOKEN", ""))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    end = int(time.time()) // STEP * STEP  # alinha na grade de 10 min
    start = end - args.days * 86400
    lines = [line(ts, args.device) for ts in range(start, end + 1, STEP)]

    if args.dry_run:
        print(f"{len(lines)} pontos; primeiras linhas:")
        print("\n".join(lines[:3]))
        return

    if not args.token:
        sys.exit("Token ausente: defina INFLUXDB_ADMIN_TOKEN no .env ou use --token.")

    try:
        for i in range(0, len(lines), BATCH):
            post(args.url, args.org, args.bucket, args.token, lines[i : i + BATCH])
    except urllib.error.HTTPError as e:
        sys.exit(f"Erro HTTP {e.code}: {e.read().decode(errors='replace')}")
    except urllib.error.URLError as e:
        sys.exit(f"Não consegui conectar em {args.url}: {e.reason}")

    print(f"OK: {len(lines)} pontos gravados em '{args.bucket}' (org '{args.org}').")


if __name__ == "__main__":
    main()