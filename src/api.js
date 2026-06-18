const DEFAULT_TIMEOUT_MS = 12000;

export class CoordinatorApi {
  constructor(baseUrl, options = {}) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

    if (!this.fetchImpl) {
      throw new Error("A fetch implementation is required.");
    }
  }

  health() {
    return this.request("/health");
  }

  nodes() {
    return this.request("/nodes");
  }

  jobs() {
    return this.request("/jobs");
  }

  job(jobId) {
    return this.request(`/jobs/${encodeURIComponent(jobId)}`);
  }

  events() {
    return this.request("/events");
  }

  createJob(payload) {
    return this.request("/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  }

  async request(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(new URL(path, this.baseUrl), {
        ...options,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...(options.headers || {})
        }
      });

      const text = await response.text();
      const payload = text ? parseJson(text) : null;

      if (!response.ok) {
        const message = payload?.error || payload?.message || `Coordinator returned HTTP ${response.status}`;
        throw new Error(message);
      }

      return payload;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error(`Coordinator request timed out after ${this.timeoutMs} ms.`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function normalizeBaseUrl(value) {
  if (!value || !String(value).trim()) {
    throw new Error("Coordinator URL is required.");
  }

  const parsed = new URL(String(value).trim());
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Coordinator URL must start with http:// or https://.");
  }

  parsed.hash = "";
  parsed.search = "";
  return parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Coordinator returned invalid JSON.");
  }
}
