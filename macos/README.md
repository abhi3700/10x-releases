# 10x macOS executables

This folder contains the native 10x services for Apple silicon Macs (`arm64` / `aarch64`).
They are built by the repository's `release.sh` with its pinned Rust toolchain and optimized Cargo
release profile.

The binaries require macOS 11 or newer. They are not compatible with Intel (`x86_64`) Macs.

## Contents

| File | Purpose |
| --- | --- |
| `t-api-service` | Axum API server; connects to Redis, BNB Chain RPC, and CoinGecko |
| `hydra` | Hydra monitoring, backfill, prediction, strategy, and Telegram runtime |
| `SHA256SUMS` | SHA-256 checksums for both executables |

The prebuilt Dioxus frontend is distributed separately in `../app/dist/`. Configure its
`runtime-config.js` before hosting it; no frontend compilation is required.

## Prerequisites

Install Redis:

```bash
brew install redis
```

You also need:

- a BNB Chain WebSocket RPC URL;
- a CoinGecko API key;
- a Telegram bot token; and
- the numeric Telegram user ID that Hydra should accept as its owner.

**Rust**, **Cargo**, and **Dioxus** are not required to run these prebuilt executables.

## 1. Verify the download

From this folder:

```bash
shasum -a 256 -c SHA256SUMS
file t-api-service hydra
```

Both checksum lines should report `OK`, and `file` should identify both files as `Mach-O 64-bit
executable arm64`.

## 2. Configure the services

Copy the release environment template and edit the private `.env` file:

```bash
cp ../.env.template .env
```

Set every value shown below:

```dotenv
PORT=10101
REDIS_URI=redis://127.0.0.1:7001
BSC_WS_RPC_URL=wss://YOUR_BNB_CHAIN_PROVIDER
COINGECKO_API_KEY=YOUR_COINGECKO_API_KEY

OWNER_TELEGRAM_ID=YOUR_NUMERIC_TELEGRAM_ID
TELOXIDE_TOKEN=YOUR_TELEGRAM_BOT_TOKEN
T_API_BASE_URL=http://127.0.0.1:10101
```

> `COINGECKO_API_KEY` is kept as optional to keep a low running cost. Therefore, all the price_usd is calculated as 1:1 pricing for stablecoins.

Do not commit or share `.env`; it contains credentials.

The API binds to all network interfaces. Run it only on a trusted network, keep the macOS firewall
enabled, and do not expose its port directly to the public internet.

## 3. Start Redis

Create a persistent data directory and start Redis on the port used above:

```bash
mkdir -p "$HOME/Library/Application Support/10x/redis-data"

redis-server \
  --port 7001 \
  --dir "$HOME/Library/Application Support/10x/redis-data" \
  --dbfilename dump.rdb \
  --daemonize yes

redis-cli -p 7001 ping
```

The last command should print `PONG`.

## 4. Start the API

In a terminal, change to this folder and run:

```bash
chmod +x t-api-service hydra
./t-api-service
```

Keep it running, then verify it from another terminal:

```bash
curl http://127.0.0.1:10101/healthz
```

## 5. Start Hydra

After the API health check succeeds, open another terminal, change to this folder, and run:

```bash
caffeinate -dimsu ./hydra
```

`caffeinate` is included with macOS and keeps the host awake while Hydra is running.

## Shutdown

1. Stop Hydra with `Ctrl+C`.
2. Stop the API with `Ctrl+C`.
3. Persist and stop Redis:

```bash
redis-cli -p 7001 shutdown save
```

Redis will reload `dump.rdb` from the configured data directory the next time it starts.

## macOS security note

These binaries currently have an ad-hoc linker signature; they are not Developer ID signed or
Apple-notarized. Only run artifacts obtained from a trusted 10x release. macOS may require explicit
approval in **System Settings > Privacy & Security** when an executable was downloaded from the
internet.
