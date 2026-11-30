import type { JSX } from "react";

export interface DevSignInProps {
  /** Called with the new access token. Default: go back to `?redirect=` (same origin only). */
  onSignedIn?: (accessToken: string) => void;
  onCancel?: () => void;
  /** The proxied accounts API. Default "/api". */
  apiBase?: string;
}

export declare function DevSignIn(props: DevSignInProps): JSX.Element;
export default DevSignIn;

export declare function devSignInReturnUrl(search?: string, origin?: string): string;
export declare function devSignInUrl(returnUrl?: string): string;
