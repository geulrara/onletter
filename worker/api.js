import { createSession, currentUser, digest, hashPassword, sessionCookie } from "./auth.js";

const idPattern = /^[a-zA-Z0-9_.-]{3,40}$/;
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });

function requireDb(env) {
  if (!env.DB) throw new Error("D1 binding DB is not configured.");
}

export async function apiRequest(request, env, path) {
  requireDb(env);
  const body = await request.json().catch(() => ({}));
  const user = await currentUser(request, env);
  if (path === "/orders" && request.method === "GET") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    const query = user.role === "admin" ? "SELECT * FROM orders ORDER BY created_at DESC" : "SELECT * FROM orders WHERE owner_id = ? ORDER BY created_at DESC";
    const result = user.role === "admin" ? await env.DB.prepare(query).all() : await env.DB.prepare(query).bind(user.id).all();
    return json({ orders: result.results || [] });
  }
  const shippingMatch = path.match(/^\/orders\/([^/]+)\/shipping$/);
  if (shippingMatch && request.method === "PATCH") {
    if (!user || user.role !== "admin") return json({ error: "관리자 권한이 필요합니다." }, 403);
    await env.DB.prepare("UPDATE orders SET carrier = ?, tracking_number = ?, status = ?, updated_at = datetime('now') WHERE id = ?").bind(body.carrier || "", body.trackingNumber || "", body.status || "SHIPPING", shippingMatch[1]).run();
    return json({ ok: true });
  }
  if (path === "/auth/signup" && request.method === "POST") {
    if (!idPattern.test(body.loginId || "") || typeof body.password !== "string" || body.password.length < 8) return json({ error: "아이디는 3자 이상, 비밀번호는 8자 이상이어야 합니다." }, 400);
    const { hash, salt } = await hashPassword(body.password);
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare("INSERT INTO users (id, login_id, password_hash, password_salt) VALUES (?, ?, ?, ?)").bind(id, body.loginId, hash, salt).run();
    } catch {
      return json({ error: "이미 사용 중인 아이디입니다." }, 409);
    }
    const session = await createSession(id, env);
    return json({ user: { id, loginId: body.loginId, role: "user" } }, 201, { "Set-Cookie": sessionCookie(session.token) });
  }
  if (path === "/auth/login" && request.method === "POST") {
    let user = await env.DB.prepare("SELECT * FROM users WHERE login_id = ?").bind(body.loginId || "").first();
    if (!user && body.loginId === (env.ADMIN_LOGIN_ID || "geulrara") && body.password === env.ADMIN_INITIAL_PASSWORD) {
      const { hash, salt } = await hashPassword(body.password);
      const id = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO users (id, login_id, password_hash, password_salt, role) VALUES (?, ?, ?, ?, 'admin')").bind(id, body.loginId, hash, salt).run();
      user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
    }
    if (!user) return json({ error: "아이디 또는 비밀번호가 올바르지 않습니다." }, 401);
    const { hash } = await hashPassword(body.password || "", user.password_salt);
    if (hash !== user.password_hash) return json({ error: "아이디 또는 비밀번호가 올바르지 않습니다." }, 401);
    const session = await createSession(user.id, env);
    return json({ user: { id: user.id, loginId: user.login_id, role: user.role } }, 200, { "Set-Cookie": sessionCookie(session.token) });
  }
  if (path === "/auth/me" && request.method === "GET") {
    const user = await currentUser(request, env);
    return user ? json({ user: { id: user.id, loginId: user.login_id, role: user.role } }) : json({ error: "로그인이 필요합니다." }, 401);
  }
  if (path === "/auth/logout" && request.method === "POST") {
    const token = request.headers.get("Cookie")?.match(/(?:^|;\s*)onletter_session=([^;]+)/)?.[1];
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await digest(decodeURIComponent(token))).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  return json({ error: "Not found." }, 404);
}
