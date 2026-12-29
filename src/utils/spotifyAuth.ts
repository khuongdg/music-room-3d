const STORAGE_KEYS = {
  CLIENT_ID: 'vinyl_room_spotify_client_id',
  CODE_VERIFIER: 'vinyl_room_spotify_pkce_verifier',
  ACCESS_TOKEN: 'vinyl_room_spotify_access_token',
  REFRESH_TOKEN: 'vinyl_room_spotify_refresh_token',
  EXPIRES_AT: 'vinyl_room_spotify_expires_at',
} as const;

const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-modify-playback-state',
  'user-read-playback-state',
].join(' ');

export function getSpotifyRedirectUri(): string {
  return `${window.location.origin}/`;
}

export function getSpotifyClientId(): string {
  const envId = import.meta.env.SPOTIFY_CLIENT_ID?.trim();
  if (envId && envId !== 'your_spotify_client_id_here') return envId;
  return (localStorage.getItem(STORAGE_KEYS.CLIENT_ID) ?? '').trim();
}

export function setStoredSpotifyClientId(clientId: string) {
  const cleaned = clientId.trim();
  if (cleaned) {
    localStorage.setItem(STORAGE_KEYS.CLIENT_ID, cleaned);
  } else {
    localStorage.removeItem(STORAGE_KEYS.CLIENT_ID);
  }
}

function generateRandomString(length: number): string {
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (v) => possible[v % possible.length]).join('');
}

async function sha256Base64Url(plain: string): Promise<string> {
  if (!window.isSecureContext || !crypto?.subtle) {
    throw new Error(
      'Đăng nhập Spotify yêu cầu HTTPS (hoặc 127.0.0.1 trên máy tính). Khi test trên điện thoại, hãy dùng link HTTPS (VD: npx cloudflared tunnel hoặc deploy lên Vercel).'
    );
  }
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Starts Spotify OAuth 2.0 PKCE login redirect.
 */
export async function startSpotifyLogin(customClientId?: string): Promise<void> {
  if (customClientId !== undefined) {
    setStoredSpotifyClientId(customClientId);
  }
  const clientId = getSpotifyClientId();
  if (!clientId) {
    throw new Error('Vui lòng nhập Spotify Client ID trước khi đăng nhập.');
  }

  const codeVerifier = generateRandomString(64);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  localStorage.setItem(STORAGE_KEYS.CODE_VERIFIER, codeVerifier);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    redirect_uri: getSpotifyRedirectUri(),
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}

export interface SpotifySessionSnapshot {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  clientId: string;
}

const sessionListeners = new Set<() => void>();

export function subscribeSpotifySessionChange(cb: () => void): () => void {
  sessionListeners.add(cb);
  return () => {
    sessionListeners.delete(cb);
  };
}

function notifySpotifySessionChange() {
  sessionListeners.forEach((cb) => cb());
}

export function exportSpotifySession(): SpotifySessionSnapshot | null {
  const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) ?? '0');
  const clientId = getSpotifyClientId();
  if (!accessToken && !refreshToken) return null;
  return {
    accessToken: accessToken ?? '',
    refreshToken: refreshToken ?? null,
    expiresAt,
    clientId,
  };
}

export function importSpotifySession(
  session: SpotifySessionSnapshot | null | undefined
): boolean {
  if (!session || (!session.accessToken && !session.refreshToken)) {
    return false;
  }
  if (session.accessToken) {
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, session.accessToken);
  }
  if (session.refreshToken) {
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, session.refreshToken);
  }
  if (session.expiresAt) {
    localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, String(session.expiresAt));
  }
  if (session.clientId && !getSpotifyClientId()) {
    setStoredSpotifyClientId(session.clientId);
  }
  return true;
}

function saveTokenResponse(data: TokenResponse) {
  const expiresAt = Date.now() + (data.expires_in - 60) * 1000;
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, data.access_token);
  localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, String(expiresAt));
  if (data.refresh_token) {
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, data.refresh_token);
  }
  notifySpotifySessionChange();
}

/**
 * Exchanges ?code=... returned by Spotify redirect into an access token.
 * Returns true if an OAuth callback was handled.
 */
export async function handleSpotifyCallback(): Promise<{
  handled: boolean;
  error?: string;
}> {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');
  const code = params.get('code');

  if (!code && !error) {
    return { handled: false };
  }

  // Clean query string immediately
  window.history.replaceState({}, document.title, window.location.pathname);

  if (error) {
    return { handled: true, error: `Spotify từ chối đăng nhập: ${error}` };
  }

  const clientId = getSpotifyClientId();
  const codeVerifier = localStorage.getItem(STORAGE_KEYS.CODE_VERIFIER);
  if (!clientId || !codeVerifier || !code) {
    return { handled: true, error: 'Thiếu mã xác thực PKCE. Vui lòng thử đăng nhập lại.' };
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: codeVerifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    return { handled: true, error: `Không thể lấy token Spotify (${res.status}): ${errText}` };
  }

  const data = (await res.json()) as TokenResponse;
  saveTokenResponse(data);
  localStorage.removeItem(STORAGE_KEYS.CODE_VERIFIER);
  return { handled: true };
}

/**
 * Forces a Spotify access token refresh using the stored refresh_token.
 */
export async function refreshSpotifyToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  const clientId = getSpotifyClientId();
  if (!refreshToken || !clientId) {
    return null;
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) {
      logoutSpotify();
      return null;
    }
    const data = (await res.json()) as TokenResponse;
    saveTokenResponse(data);
    return data.access_token;
  } catch {
    return null;
  }
}

/**
 * Returns a valid Spotify access token, automatically refreshing if expired.
 */
export async function getValidSpotifyToken(): Promise<string | null> {
  const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT) ?? '0');

  if (token && Date.now() < expiresAt) {
    return token;
  }

  return refreshSpotifyToken();
}

export function hasSpotifySession(): boolean {
  return Boolean(
    localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) ||
      localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)
  );
}

export function logoutSpotify() {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
  localStorage.removeItem(STORAGE_KEYS.CODE_VERIFIER);
  notifySpotifySessionChange();
}
