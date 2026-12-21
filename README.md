# 10x releases

## macOS

### Generate release artifacts

Maintainers must run the release from the private repository on an Apple silicon Mac with the pinned
Rust toolchain, Dioxus CLI (`dx`), and Binaryen's `wasm-opt` installed. From the repository root:

```bash
./release.sh
```

The script builds optimized API and Hydra executables, verifies their architecture, copies them into
`releases/macos/`, regenerates `SHA256SUMS`, creates the optimized web bundle, and copies it into
`releases/app/dist/` with the release API URL.

### API, Hydra

`macos/` contains optimized, prebuilt `t-api-service` and `hydra` executables for Apple silicon Macs.
Recipients do not need Rust, Cargo, or the private source repository. Follow
[`macos/README.md`](macos/README.md) to verify the checksums, configure the services, and run API and
Hydra in separate terminals.

### App

`app/dist/` is the optimized, prebuilt 10x web application. It contains everything needed to host
the frontend; recipients do not need the private source repository, Rust, Cargo, Dioxus, or a local
compilation step.

#### Configure the API endpoint

The packaged app defaults to `http://127.0.0.1:10101` for a browser on the API host. When opened
through the 10x Tailscale Serve URL on port `10103`, it uses the same HTTPS hostname on port
`10101`. For a different deployment, edit `apiBaseUrl` in `app/dist/runtime-config.js`:

```js
globalThis.__TENX_CONFIG__ = {
    apiBaseUrl: "https://api.example.com",
};
```

Use an HTTPS API URL when hosting the app over HTTPS, including on Cloudflare Pages.

Changing `runtime-config.js` does not require recompiling the app.

#### Preview locally

From the `releases/app/` directory:

```bash
npx serve dist --single -l tcp://127.0.0.1:10103
```

Then open `http://127.0.0.1:10103`.

#### Deploy to Cloudflare Pages with Wrangler

Install Node.js/npm, authenticate Wrangler, and create a Direct Upload Pages project once:

```bash
npx wrangler login
npx wrangler pages project create
```

From the `releases/app/` directory, deploy the already-built assets:

```bash
npx wrangler pages deploy dist --project-name YOUR_PROJECT_NAME
```

For later releases, update `runtime-config.js` if necessary and run the same deploy command. Wrangler
uploads `dist/` directly; it does not need access to the private application source. See Cloudflare's
[Direct Upload documentation](https://developers.cloudflare.com/pages/get-started/direct-upload/)
for project and deployment details.
