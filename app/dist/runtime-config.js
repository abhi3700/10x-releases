// Resolve the API here for this prebuilt app. Edit apiBaseUrl to use a different API.
(() => {
    const { protocol, hostname, port } = globalThis.location;
    const onTailnet = protocol === "https:" && hostname.endsWith(".ts.net") && port === "10103";
    globalThis.__TENX_CONFIG__ = {
        apiBaseUrl: onTailnet ? `https://${hostname}:10101` : "http://127.0.0.1:10101",
    };
})();
