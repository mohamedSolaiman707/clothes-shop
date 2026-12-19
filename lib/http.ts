// Perf phase 3 (JS diet): storefront HTTP calls no longer ship
// axios (~17.6KB gzip in every guest page via the sync components
// and favorites hook). This is a fetch wrapper with the exact
// axios subset the storefront uses — get/post/put/patch/delete
// resolving to { data, status } and rejecting with an error that
// carries .response.{data,status}, so existing catch blocks that
// read error?.response?.data?.error keep working unchanged.
// Call sites only swap the import: `import { http as axios }`.
// Admin keeps real axios (tables/import rely on more of it, and
// admin JS weight does not hurt shoppers).

type HttpConfig = {
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

export type HttpResponse<T = any> = { data: T; status: number };

export class HttpError extends Error {
  response: { data: unknown; status: number };
  constructor(status: number, data: unknown) {
    super(`Request failed with status ${status}`);
    this.name = "HttpError";
    this.response = { data, status };
  }
}

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  config?: HttpConfig
): Promise<HttpResponse<T>> {
  let fullUrl = url;
  if (config?.params) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(config.params)) {
      if (value !== undefined && value !== null) {
        search.set(key, String(value));
      }
    }
    const query = search.toString();
    if (query) fullUrl += (url.includes("?") ? "&" : "?") + query;
  }

  const response = await fetch(fullUrl, {
    signal: config?.timeoutMs ? AbortSignal.timeout(config.timeoutMs) : undefined,
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...config?.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw new HttpError(response.status, data);
  }
  return { data: data as T, status: response.status };
}

export const http = {
  get: <T = any>(url: string, config?: HttpConfig) =>
    request<T>("GET", url, undefined, config),
  post: <T = any>(url: string, body?: unknown, config?: HttpConfig) =>
    request<T>("POST", url, body, config),
  put: <T = any>(url: string, body?: unknown, config?: HttpConfig) =>
    request<T>("PUT", url, body, config),
  patch: <T = any>(url: string, body?: unknown, config?: HttpConfig) =>
    request<T>("PATCH", url, body, config),
  delete: <T = any>(url: string, config?: HttpConfig) =>
    request<T>("DELETE", url, undefined, config),
};
