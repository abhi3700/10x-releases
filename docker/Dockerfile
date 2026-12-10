# syntax=docker/dockerfile:1.7@sha256:a57df69d0ea827fb7266491f2813635de6f17269be881f696fbfdf2d83dda33e

# These are multi-platform manifest digests for the official images. Buildx
# selects the linux/amd64 or linux/arm64 child image for each target platform.
ARG RUST_IMAGE=rust:1.92.0-bookworm@sha256:e90e846de4124376164ddfbaab4b0774c7bdeef5e738866295e5a90a34a307a2
ARG RUNTIME_IMAGE=debian:bookworm-slim@sha256:88200866dfff7ea7f5cbcb6ec7c8a701889efe6fe859fe64d6990e4b07ea4171

FROM ${RUST_IMAGE} AS builder-base

ARG TARGETARCH
ARG RUST_TOOLCHAIN=nightly-2025-09-18

ENV CARGO_INCREMENTAL=0 \
	RUSTUP_TOOLCHAIN=${RUST_TOOLCHAIN}

WORKDIR /workspace

# APT validates Debian's signed repository metadata and packages. Keep build
# dependencies out of the final image and remove package indexes immediately.
RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
		ca-certificates \
		git \
		libssl-dev \
		pkg-config \
	&& rm -rf /var/lib/apt/lists/*

# Match rust-toolchain.toml exactly. rustup validates downloaded components
# against the checksums published in the pinned toolchain manifest.
RUN rustup set auto-self-update disable \
	&& rustup toolchain install "${RUST_TOOLCHAIN}" \
		--profile minimal \
		--component rust-analyzer \
		--component rust-src

COPY . .

# --locked prevents dependency resolution from changing Cargo.lock. Registry
# sources are architecture-independent; compiled output is cached per target.
FROM builder-base AS api-builder

RUN --mount=type=secret,id=github_netrc,target=/root/.netrc,mode=0400,required=true \
	--mount=type=cache,id=tenx-cargo-registry,target=/usr/local/cargo/registry,sharing=locked \
	--mount=type=cache,id=tenx-cargo-git,target=/usr/local/cargo/git,sharing=locked \
	--mount=type=cache,id=tenx-target-${TARGETARCH},target=/workspace/target,sharing=locked \
	GIT_TERMINAL_PROMPT=0 cargo build --locked --release --package t-api --bin t-api-service \
	&& install -D -m 0555 target/release/t-api-service /out/t-api-service

FROM builder-base AS hydra-builder

RUN --mount=type=secret,id=github_netrc,target=/root/.netrc,mode=0400,required=true \
	--mount=type=cache,id=tenx-cargo-registry,target=/usr/local/cargo/registry,sharing=locked \
	--mount=type=cache,id=tenx-cargo-git,target=/usr/local/cargo/git,sharing=locked \
	--mount=type=cache,id=tenx-target-${TARGETARCH},target=/workspace/target,sharing=locked \
	GIT_TERMINAL_PROMPT=0 cargo build --locked --release --package hydra --bin hydra \
	&& install -D -m 0555 target/release/hydra /out/hydra

FROM ${RUNTIME_IMAGE} AS runtime-base

# The API and Hydra HTTPS clients need trusted CA roots and OpenSSL. No
# compiler, Cargo, Git, or development headers are copied from the builder.
RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
		ca-certificates \
		libssl3 \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt

# Numeric ownership avoids adding account-management packages solely to create
# runtime users. Both services are stateless and do not require a writable home.
STOPSIGNAL SIGTERM

FROM runtime-base AS api

ARG VCS_REF=unknown

LABEL org.opencontainers.image.title="10x API" \
	org.opencontainers.image.description="10x API service" \
	org.opencontainers.image.source="https://github.com/abhi3700/10x" \
	org.opencontainers.image.revision="${VCS_REF}"

# Curl is installed only in the API image for its local health probe.
RUN apt-get update \
	&& DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends curl \
	&& rm -rf /var/lib/apt/lists/*

COPY --from=api-builder --chown=65532:65532 --chmod=0555 \
	/out/t-api-service /usr/local/bin/t-api-service

ENV PORT=10101

USER 65532:65532

EXPOSE 10101

HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=12 \
	CMD ["curl", "--fail", "--silent", "--show-error", "http://127.0.0.1:10101/healthz"]

ENTRYPOINT ["/usr/local/bin/t-api-service"]

FROM runtime-base AS hydra

ARG VCS_REF=unknown

LABEL org.opencontainers.image.title="10x Hydra" \
	org.opencontainers.image.description="10x market monitoring and prediction runtime" \
	org.opencontainers.image.source="https://github.com/abhi3700/10x" \
	org.opencontainers.image.revision="${VCS_REF}"

COPY --from=hydra-builder --chown=65532:65532 --chmod=0555 /out/hydra /usr/local/bin/hydra

USER 65532:65532

ENTRYPOINT ["/usr/local/bin/hydra"]
