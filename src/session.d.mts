export declare const ACCOUNTS_API_ORIGIN: "https://accounts-api.empowered.vote";

export declare function accountsApiBase(isDev: boolean): string;

export type CookieSession =
  | { status: "authenticated"; accessToken: string }
  | { status: "signed_out" }
  | { status: "unavailable" };

export interface SessionOptions {
  apiBase: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  retryDelayMs?: number;
}

export declare function sessionFromCookie(options: SessionOptions): Promise<CookieSession>;

export declare function purgeStoredTokens(keys: string[]): void;

export interface AccessTokenHolder {
  get(): string | null;
  set(token: string | null): void;
  clear(): void;
  refresh(): Promise<CookieSession>;
  subscribe(listener: (token: string | null) => void): () => void;
}

export declare function createAccessTokenHolder(options: SessionOptions): AccessTokenHolder;

/** Strips a `#access_token=` fragment and ignores it (audit F6-05). Always null. */
export declare function takeHashToken(): null;

export declare function signOutSession(options: {
  apiBase: string;
  accessToken?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<void>;
