export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

const buildUrl = (path: string) => {
  const normalisedBase = API_BASE_URL.length ? API_BASE_URL : "";
  const trimmedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalisedBase}/api${trimmedPath}`;
};

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
}

export const apiRequest = async <T>(path: string, options: ApiRequestOptions = {}, token?: string | null): Promise<T> => {
  const url = buildUrl(path);
  const headers = new Headers(options.headers ?? {});
  const isFormData = options.body instanceof FormData;

  if (!isFormData) {
    headers.set("Accept", "application/json");
    if (options.body && !(options.body instanceof Blob)) {
      headers.set("Content-Type", "application/json");
    }
  }

  if (token && !options.skipAuth) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return {} as T;
  }

  const text = await response.text();
  let payload: unknown = null;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null && "message" in (payload as Record<string, unknown>)
      ? String((payload as Record<string, unknown>).message ?? response.statusText)
      : response.statusText || (typeof payload === "string" && payload.trim().length ? payload : "Request failed");

    throw new ApiError(message, response.status, payload);
  }

  return payload as T;
};
