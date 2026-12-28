export interface AuthUserDTO {
  id: number;
  email: string;
  display_name: string | null;
  created_at: string;
}

// Keep session token strictly in JS memory (never localStorage or sessionStorage).
let activeToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  activeToken = token;
}

export function getAuthToken(): string | null {
  return activeToken;
}

export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && activeToken) {
    activeToken = null;
    unauthorizedHandler?.();
  }
  return response;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUserDTO }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await readError(res, 'Unable to create account.'));
  }
  const data = (await res.json()) as { token: string; user: AuthUserDTO };
  setAuthToken(data.token);
  return data;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUserDTO }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await readError(res, 'Invalid email or password.'));
  }
  const data = (await res.json()) as { token: string; user: AuthUserDTO };
  setAuthToken(data.token);
  return data;
}

export async function logoutAccount(): Promise<void> {
  const token = activeToken;
  setAuthToken(null);
  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Token is already cleared locally
  }
}
