const SESSION_DAYS = 14;
const encoder = new TextEncoder();

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function digest(value) {
  return toBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

export async function hashPassword(password, salt = toBase64(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromBase64(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  return { hash: toBase64(new Uint8Array(bits)), salt };
}

export function sessionCookie(token, maxAge = SESSION_DAYS * 86400) {
  return `onletter_session=${encodeURIComponent(token)}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function readSessionToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)onletter_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function currentUser(request, env) {
  const token = readSessionToken(request);
  if (!token || !env.DB) return null;
  const tokenHash = await digest(token);
  return env.DB.prepare("SELECT users.id, users.login_id, users.role FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > datetime('now')").bind(tokenHash).first();
}

export async function createSession(userId, env) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await digest(token), userId, expiresAt).run();
  return { token, expiresAt };
}

export { digest };
