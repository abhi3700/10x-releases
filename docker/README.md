# 10x Docker stack

This directory runs the backend as one Docker Compose project containing three isolated
containers:

- `redis`: private persistent datastore;
- `api`: the `t-api-service` HTTP server;
- `hydra`: the Hydra worker and Telegram bot.

API and Hydra are separate services, so each has its own logs, shell, restart policy, and lifecycle.
Redis is also separate because a container should normally have one primary process. You still start
and stop the complete stack with one command.

The default Redis setup is the best fit for a single-machine deployment: its port is not published,
and its data lives in the Docker named volume `tenx_redis-data`. Use a managed Redis service later if
you need multi-host availability, automated remote backups, or provider-managed failover.

The same Dockerfile builds both application images for `linux/amd64` and `linux/arm64`. The native
executables in `releases/macos/` remain independent and unchanged.

## Prerequisites

- Docker Engine or Docker Desktop;
- Docker Compose 2.35 or newer;
- enough disk space and memory to compile the Rust workspace on the first build.

Run the commands below from the root of the 10x repository.

## Configure

Create a private environment file:

```bash
cp releases/docker/.env.example releases/docker/.env
```

Set the required values in `releases/docker/.env`:

```dotenv
RPC_HTTP_URL=https://YOUR_RPC_HTTP_URL
# RPC_WS_URL=wss://YOUR_RPC_WS_URL
# COINGECKO_API_KEY=YOUR_COINGECKO_API_KEY  # Optional off-chain price lookup
OWNER_TELEGRAM_ID=YOUR_NUMERIC_TELEGRAM_ID
TELOXIDE_TOKEN=YOUR_TELEGRAM_BOT_TOKEN
VCS_REF=local
```

The populated `.env` is ignored by Git and excluded from the Docker build context. Do not put these
values in the Dockerfile, Compose file, image build arguments, or source control.

The API uses `RPC_HTTP_URL` for chain reads and `RPC_WS_URL` for subscriptions. An existing
WebSocket-only configuration still supports reads. To configure gateway-managed providers, pair
each entry in `PROVIDER_NAMES` with its key in `PROVIDER_KEYS`. Set `EVM_RPC_MODE=line` to advance
through the list on rate limits and stop with `All exhausted..` after the last key. Line mode resumes
at the position saved in Redis when the API restarts. Set `start_index=0` to start at the first key
and save that position. Leave `start_index` blank to resume automatically. The default `adaptive`
mode uses `MULTI_ENABLED` and `EVM_RPC_ATTEMPTS`.

For source builds, keep a `.netrc` file outside the repository with the `github.com` machine,
your GitHub login, and a token with read access to `abhi3700/web3-rpc-gateway`. Set the file mode to
`0600`. Compose reads `~/.config/10x/github.netrc` by default. Set `TENX_GITHUB_NETRC_FILE` to use
another file. BuildKit mounts it only while Cargo builds.
[Docker build secrets](https://docs.docker.com/build/building/secrets/)

## Build and start

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  up --build --detach
```

Compose builds the API and Hydra images for the current machine architecture, starts Redis, waits
for Redis to be healthy, starts API, waits for API to be healthy, and then starts Hydra.

Inspect the stack:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  ps
```

The API is reachable only from the Docker host by default:

```bash
curl --fail http://127.0.0.1:10101/healthz
```

Redis is intentionally not available through a host port. API reaches it privately at
`redis://redis:6379`, and Hydra reaches API privately at `http://api:10101`.

## Use separate terminals

Follow API output in one terminal:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  logs --follow --tail 100 api
```

Follow Hydra output in a second terminal:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  logs --follow --tail 100 hydra
```

If an interactive shell is needed for diagnostics, each application container has `/bin/sh`:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  exec api /bin/sh

docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  exec hydra /bin/sh
```

Open a Redis console without publishing its port:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  exec redis redis-cli
```

Application containers use a read-only root filesystem. Treat their shells as diagnostic sessions,
not as a place to install packages or make durable changes.

## Stop, restart, and update

Stop the containers while retaining Redis data:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  down
```

Restart one service without touching the other services:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  restart hydra
```

Rebuild after source changes:

```bash
docker compose \
  --env-file releases/docker/.env \
  --file releases/docker/compose.yaml \
  up --build --detach
```

`docker compose down --volumes` deletes the `tenx_redis-data` volume and all Redis data. Use it only
when a complete database reset is intentional.

## Local Redis versus managed Redis

Keep the included Redis service for development and a straightforward single-machine deployment.
The named volume survives container replacement, image rebuilds, ordinary `down`, and host restarts
when Docker starts again.

For a production deployment that must survive loss of the Docker host, use a managed or separately
operated Redis instance with authentication, encryption in transit, backups, and a tested restore
procedure. Point API's `REDIS_URI` at that instance and remove its `depends_on: redis` relationship;
Hydra still talks only to API and needs no Redis credentials.

## Multi-platform release images

One Dockerfile is sufficient. It exposes two final build targets, `api` and `hydra`. Buildx can
publish each target as a multi-platform image containing both AMD64 and ARM64 variants.

Create a container-backed builder once if necessary:

```bash
docker buildx create --name tenx-multiarch --driver docker-container --use
docker buildx inspect --bootstrap
```

Publish API:

```bash
docker buildx build \
  --pull \
  --platform linux/amd64,linux/arm64 \
  --file releases/docker/Dockerfile \
  --target api \
  --secret id=github_netrc,src="${TENX_GITHUB_NETRC_FILE:-$HOME/.config/10x/github.netrc}" \
  --tag REGISTRY/NAMESPACE/10x-api:TAG \
  --build-arg VCS_REF="$(git rev-parse HEAD)" \
  --provenance=mode=max \
  --sbom=true \
  --push \
  .
```

Publish Hydra:

```bash
docker buildx build \
  --pull \
  --platform linux/amd64,linux/arm64 \
  --file releases/docker/Dockerfile \
  --target hydra \
  --secret id=github_netrc,src="${TENX_GITHUB_NETRC_FILE:-$HOME/.config/10x/github.netrc}" \
  --tag REGISTRY/NAMESPACE/10x-hydra:TAG \
  --build-arg VCS_REF="$(git rev-parse HEAD)" \
  --provenance=mode=max \
  --sbom=true \
  --push \
  .
```

Replace the local `build` sections in `compose.yaml` with the published immutable image digests when
deploying prebuilt release images.

## Security design

- Rust, Debian, and Redis inputs are official images pinned by multi-platform digest.
- The Rust toolchain matches `rust-toolchain.toml`, and Cargo builds with `--locked`.
- The build context excludes `.env` files, keys, Git history, Redis state, and build output.
- Runtime images contain no compiler, Cargo, Git, source tree, or development headers.
- API and Hydra run as numeric user/group `65532:65532`; Redis runs as its unprivileged `redis`
  account.
- All Linux capabilities are dropped, privilege escalation is disabled, and root filesystems are
  read-only.
- Redis is attached only to an internal Docker network and has no published port.
- API is bound to `127.0.0.1:10101`, not every host interface.

Digest pinning prevents an upstream tag from silently changing, but it also freezes the referenced
base layers. Periodically review and deliberately update the pinned digests, rebuild with `--pull`,
scan both architectures, and deploy release images by immutable digest.
