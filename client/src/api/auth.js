// client/src/api/auth.js
// Calls to the login endpoints (/api/auth/...). The Vite proxy forwards /api to the Express server.
// The login cookie is httpOnly, so JavaScript never sees the token; the browser sends it by itself.

async function post(path, body) {
  let response;
  try {
    response = await fetch(`/api/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }

  // The body may be empty or not JSON (for example when the proxy cannot reach the server).
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error((data && data.error) || 'Something went wrong. Please try again.');
  }
  return data;
}

// -> { user: { id, name, email } }
export const login = (body) => post('login', body);
export const register = (body) => post('register', body);

// -> { user: { id, name, email } }, or { user: null } when nobody is logged in.
// A 401 is not an error here: the Dashboard simply shows a general welcome.
export async function getMe() {
  let response;
  try {
    response = await fetch('/api/auth/me');
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (response.status === 401) return { user: null };

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error((data && data.error) || 'Something went wrong. Please try again.');
  }
  return data;
}
