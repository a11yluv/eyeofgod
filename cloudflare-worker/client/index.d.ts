export type EogCategory = "visitors" | "crawler" | "bots" | "errors" | "audit";

export interface EogArchiveRecord {
  category: EogCategory;
  data: Record<string, unknown>;
  sensitive?: boolean;
}

export interface EogClientOptions {
  /** HTTPS URL of the EOG API. Defaults to the deployed EOG API. */
  baseUrl?: string;
  /** Server-side EOG_INGEST_TOKEN. Never expose this in browser code. */
  token?: string;
  /** Fetch-compatible implementation, useful for tests and custom runtimes. */
  fetchImpl?: typeof fetch;
  /** Per-request timeout in milliseconds. */
  timeoutMs?: number;
}

export class EogApiError extends Error {
  status: number;
  code: string;
}

export function createEogClient(options?: EogClientOptions): {
  health(): Promise<Record<string, unknown>>;
  status(): Promise<Record<string, unknown>>;
  cryptoStatus(): Promise<Record<string, unknown>>;
  storageStatus(): Promise<Record<string, unknown>>;
  /** Run authenticated PUT/HEAD/GET/DELETE storage verification with temporary cleanup. */
  verifyStorage(options?: { signal?: AbortSignal }): Promise<Record<string, unknown>>;
  archiveStatus(): Promise<Record<string, unknown>>;
  ingest(record: EogArchiveRecord, options?: { signal?: AbortSignal }): Promise<Record<string, unknown>>;
  checkToken(token: string, options?: { signal?: AbortSignal }): Promise<Record<string, unknown>>;
  flushArchives(options?: { signal?: AbortSignal }): Promise<Record<string, unknown>>;
};
