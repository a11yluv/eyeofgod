const DEFAULT_BASE_URL = "https://eog-api.eyeofgods.workers.dev";
const DEFAULT_TIMEOUT_MS = 8000;

export class EogApiError extends Error {
  constructor(message, { status = 0, code = "request_failed" } = {}) {
    super(message);
    this.name = "EogApiError";
    this.status = status;
    this.code = code;
  }
}

export function createEogClient({
  baseUrl = DEFAULT_BASE_URL,
  token,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch-compatible implementation is required.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60000) {
    throw new RangeError("timeoutMs must be an integer between 100 and 60000.");
  }

  const base = new URL(baseUrl);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new TypeError("baseUrl must be a clean HTTPS URL.");
  }
  base.pathname = base.pathname.replace(/\/+$/, "") + "/";

  async function request(path, { method = "GET", body, authenticated = false, signal } = {}) {
    const url = new URL(path.replace(/^\/+/, ""), base);
    if (url.origin !== base.origin) {
      throw new TypeError("API path must remain on the configured origin.");
    }

    const headers = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (authenticated) {
      if (typeof token !== "string" || token.length < 32) {
        throw new TypeError("A server-side EOG API token is required for this operation.");
      }
      headers.authorization = "Bearer " + token;
    }

    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: combinedSignal,
        redirect: "error",
        cache: "no-store",
      });
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        throw new EogApiError("The EOG API request timed out or was aborted.", {
          code: "request_timeout",
        });
      }
      throw new EogApiError("The EOG API could not be reached.", {
        code: "network_error",
      });
    }

    let payload;
    try {
      const text = await response.text();
      if (text.length > 256 * 1024) {
        throw new EogApiError("The EOG API response exceeded the client limit.", {
          status: response.status,
          code: "response_too_large",
        });
      }
      payload = text ? JSON.parse(text) : {};
    } catch (error) {
      if (error instanceof EogApiError) throw error;
      throw new EogApiError("The EOG API returned an invalid response.", {
        status: response.status,
        code: "invalid_response",
      });
    }

    if (!response.ok || payload.ok !== true) {
      throw new EogApiError("The EOG API rejected the request.", {
        status: response.status,
        code: typeof payload.error === "string" ? payload.error : "request_rejected",
      });
    }
    return payload;
  }

  return Object.freeze({
    health: () => request("health"),
    status: () => request("api/v1/status"),
    cryptoStatus: () => request("api/v1/crypto/status"),
    storageStatus: () => request("api/v1/storage/status"),
    verifyStorage: ({ signal } = {}) => request("api/v1/storage/verify", {
      method: "POST",
      body: {},
      authenticated: true,
      signal,
    }),
    archiveStatus: () => request("api/v1/archive/status", { authenticated: true }),
    ingest: (record, { signal } = {}) => request("api/v1/archive/ingest", {
      method: "POST",
      body: record,
      authenticated: true,
      signal,
    }),
    checkToken: (value, { signal } = {}) => request("api/v1/tokens/check", {
      method: "POST",
      body: { token: value },
      authenticated: true,
      signal,
    }),
    flushArchives: ({ signal } = {}) => request("api/v1/archive/flush", {
      method: "POST",
      body: {},
      authenticated: true,
      signal,
    }),
  });
}
