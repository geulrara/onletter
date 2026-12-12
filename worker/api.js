import { createSession, currentUser, digest, hashPassword, sessionCookie } from "./auth.js";
import { generateIllustration } from "./postcard-illustration.js";

import { sendAccountEmail, emailVerification, normalizedEmail } from "./email-verification.js";

const idPattern = /^[A-Za-z0-9_-]{6,15}$/;
const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d\s]).{6,}$/;
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });

function requireDb(env) {
  if (!env.DB) throw new Error("D1 binding DB is not configured.");
}

async function ensureMemberTables(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS member_addresses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT '기본 배송지',
    recipient_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    postal_code TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL,
    address_detail TEXT NOT NULL DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS member_addresses_user_id ON member_addresses(user_id)").run();
}

function publicAddress(address) {
  if (!address) return null;
  return {
    id: address.id,
    label: address.label,
    recipientName: address.recipient_name,
    phone: address.phone,
    postalCode: address.postal_code,
    address: address.address,
    addressDetail: address.address_detail,
    isDefault: Boolean(address.is_default),
  };
}

function validPassword(value) {
  return typeof value === "string" && passwordPattern.test(value);
}

function validAddress(body) {
  const values = {
    label: String(body.label || "기본 배송지").trim(),
    recipientName: String(body.recipientName || "").trim(),
    phone: String(body.phone || "").trim(),
    postalCode: String(body.postalCode || "").trim(),
    address: String(body.address || "").trim(),
    addressDetail: String(body.addressDetail || "").trim(),
    isDefault: Boolean(body.isDefault),
  };
  if (!values.recipientName || !values.phone || !values.address || values.label.length > 40 || values.recipientName.length > 40 || values.phone.length > 30 || values.postalCode.length > 20 || values.address.length > 180 || values.addressDetail.length > 120) return null;
  return values;
}

async function addressList(env, userId) {
  const result = await env.DB.prepare("SELECT * FROM member_addresses WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC").bind(userId).all();
  return (result.results || []).map(publicAddress);
}

export async function apiRequest(request, env, path) {
  requireDb(env);
  const body = await request.json().catch(() => ({}));
  const user = await currentUser(request, env);
  if (path === "/postcard/illustration" && request.method === "POST") {
    if (!user) return json({ error: "AI 엽서를 만들려면 로그인해 주세요." }, 401);
    return generateIllustration(body, env);
  }
  if (path === "/catalog" && request.method === "GET") {
    const result = await env.DB.prepare("SELECT themes.*,background,ink,sale_price FROM themes LEFT JOIN theme_designs ON theme_designs.theme_id=id LEFT JOIN theme_discounts ON theme_discounts.theme_id=id WHERE active = 1 OR kind = 'invitation' ORDER BY CAST(id AS INTEGER)").all();
    return json(result.results);
  }
  if (path === "/admin/catalog" || /^\/admin\/catalog\/\d+$/.test(path)) {
    if (user?.role !== "admin") return json({ error: "관리자 로그인이 필요합니다." }, 403);
    if (path === "/admin/catalog" && request.method === "GET") {
      return json((await env.DB.prepare("SELECT themes.*,background,ink,sale_price FROM themes LEFT JOIN theme_designs ON theme_designs.theme_id=id LEFT JOIN theme_discounts ON theme_discounts.theme_id=id WHERE active >= 0 ORDER BY CAST(id AS INTEGER)").all()).results);
    }
    const editing = path !== "/admin/catalog" && request.method === "PATCH" && body.name !== undefined;
    if (editing || (path === "/admin/catalog" && request.method === "POST")) {
      const id = path.split("/").pop();
      if (editing) {
        const stored = await env.DB.prepare("SELECT kind FROM themes WHERE id=? AND active>=0").bind(id).first();
        if (!stored) return json({error:"테마를 찾을 수 없습니다."},404);
        body.kind = stored.kind;
      }
      const categories = body.kind === "invitation" ? ["wedding","baby","party"] : body.kind === "postcard" ? ["line","calligraphy","gallery"] : [];
      if (!categories.includes(body.category) || typeof body.name !== "string" || !body.name.trim() || body.name.length > 40 || !Number.isSafeInteger(body.price) || body.price < 0) return json({ error: "테마 정보를 확인해 주세요." }, 400);
      const sale = body.sale_price ?? null;
      if (sale !== null && (!Number.isSafeInteger(sale) || sale < 0 || sale >= body.price)) return json({error:"할인가는 정가보다 낮은 0 이상의 정수로 입력해 주세요."},400);
      if (editing) {
        const colors = [body.background, body.ink];
        if (!colors.every(color => typeof color === "string" && (color === "" || /^#[0-9a-f]{6}$/i.test(color)))) return json({error:"색상은 #RRGGBB 형식으로 입력해 주세요."},400);
        await env.DB.batch([
          env.DB.prepare("UPDATE themes SET name=?,category=?,price=? WHERE id=? AND active>=0").bind(body.name.trim(),body.category,body.price,id),
          env.DB.prepare("INSERT INTO theme_designs(theme_id,background,ink) VALUES(?,?,?) ON CONFLICT(theme_id) DO UPDATE SET background=excluded.background,ink=excluded.ink").bind(id,...colors),
          sale === null ? env.DB.prepare("DELETE FROM theme_discounts WHERE theme_id=?").bind(id) : env.DB.prepare("INSERT OR REPLACE INTO theme_discounts(theme_id,sale_price) VALUES(?,?)").bind(id,sale)
        ]);
        return json({ok:true});
      }
      const insert = env.DB.prepare("INSERT INTO themes(id,kind,name,category,price) SELECT CAST(COALESCE(MAX(CAST(id AS INTEGER)),6)+1 AS TEXT),?,?,?,? FROM themes").bind(body.kind,body.name.trim(),body.category,body.price);
      if (sale === null) await insert.run();
      else await env.DB.batch([insert,env.DB.prepare("INSERT INTO theme_discounts(theme_id,sale_price) SELECT id,? FROM themes WHERE rowid=last_insert_rowid()").bind(sale)]);
      return json({ ok: true },201);
    }
    if (path !== "/admin/catalog" && (request.method === "DELETE" || (request.method === "PATCH" && typeof body.active === "boolean"))) {
      await env.DB.prepare("UPDATE themes SET active=? WHERE id=? AND active>=0").bind(request.method === "DELETE" ? -1 : Number(body.active),path.split("/").pop()).run();
      return json({ ok: true });
    }
    return json({ error: "지원하지 않는 요청입니다." },405);
  }
  if (path.startsWith("/member") || path === "/members") await ensureMemberTables(env);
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
  if (request.method === "POST" && (path === "/auth/signup" || path === "/auth/login")) {
    if (typeof body?.loginId !== "string" || !idPattern.test(body.loginId)) {
      return json({ error: "아이디는 영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요." }, 400);
    }
  }
  if (request.method === "POST" && ["/auth/email/send", "/auth/email/verify"].includes(path)) {
    return emailVerification(env, body, path.endsWith("/send"));
  }
  if (path === "/auth/signup" && request.method === "POST") {
    if (body.loginId === (env.ADMIN_LOGIN_ID || "geulrara")) return json({error:"이미 사용 중인 아이디입니다."},409);
    const email = normalizedEmail(body.email);
    if (!email || typeof body.proof !== "string" || body.proof.length !== 36) return json({error:"이메일 인증을 완료해 주세요."},400);
    const proofHash = await digest(body.proof);

    if (!validPassword(body.password)) return json({ error: "비밀번호는 영문, 숫자, 특수기호를 포함해 6자리 이상이어야 합니다." }, 400);
    if (body.password !== body.passwordConfirmation) return json({ error: "비밀번호와 비밀번호 확인이 일치하지 않습니다." }, 400);
    const { hash, salt } = await hashPassword(body.password);
    const id = crypto.randomUUID();
    try {
      const [insert] = await env.DB.batch([
        env.DB.prepare("INSERT INTO users(id,login_id,password_hash,password_salt) SELECT ?,?,?,? FROM signup_codes WHERE email=? AND proof=? AND sent>?").bind(id,body.loginId,hash,salt,email,proofHash,Date.now()-600000),
        env.DB.prepare("INSERT INTO member_emails(user_id,email) SELECT id,? FROM users WHERE id=?").bind(email,id),
        env.DB.prepare("DELETE FROM signup_codes WHERE email=? AND proof=? AND EXISTS(SELECT 1 FROM users WHERE id=?)").bind(email,proofHash,id)
      ]);
      if (!(insert.meta?.changes ?? insert.changes)) return json({error:"이메일 인증이 만료되었습니다. 다시 인증해 주세요."},400);
    } catch {
      return json({ error: "이미 사용 중인 아이디입니다." }, 409);
    }
    const welcomeMailAccepted = await sendAccountEmail(env, email, "온레터 가입이 완료되었습니다", env.welcomeHtml, "온레터 가입이 완료되었습니다.").then(() => true, () => false);
    const session = await createSession(id, env);
    return json({ welcomeMailAccepted, user: { id, loginId: body.loginId, role: "user" } }, 201, { "Set-Cookie": sessionCookie(session.token) });
  }

  if (path === "/member/profile" && request.method === "GET") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    return json({ user: { id: user.id, loginId: user.login_id, role: user.role }, addresses: await addressList(env, user.id) });
  }

  if (path === "/member/password" && request.method === "PATCH") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    if (!validPassword(body.newPassword)) return json({ error: "새 비밀번호는 영문, 숫자, 특수기호를 포함해 6자리 이상이어야 합니다." }, 400);
    if (body.newPassword !== body.newPasswordConfirmation) return json({ error: "새 비밀번호와 비밀번호 확인이 일치하지 않습니다." }, 400);
    const stored = await env.DB.prepare("SELECT password_hash, password_salt FROM users WHERE id = ?").bind(user.id).first();
    const { hash } = await hashPassword(body.currentPassword || "", stored.password_salt);
    if (hash !== stored.password_hash) return json({ error: "현재 비밀번호가 올바르지 않습니다." }, 400);
    const next = await hashPassword(body.newPassword);
    await env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(next.hash, next.salt, user.id).run();
    return json({ ok: true });
  }

  if (path === "/member/addresses" && request.method === "GET") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    return json({ addresses: await addressList(env, user.id) });
  }

  if (path === "/member/addresses" && request.method === "POST") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    const address = validAddress(body);
    if (!address) return json({ error: "배송지 정보를 확인해 주세요." }, 400);
    const existing = await env.DB.prepare("SELECT COUNT(*) AS count FROM member_addresses WHERE user_id = ?").bind(user.id).first();
    const makeDefault = address.isDefault || Number(existing?.count || 0) === 0;
    const id = crypto.randomUUID();
    const statements = [];
    if (makeDefault) statements.push(env.DB.prepare("UPDATE member_addresses SET is_default = 0 WHERE user_id = ?").bind(user.id));
    statements.push(env.DB.prepare("INSERT INTO member_addresses (id, user_id, label, recipient_name, phone, postal_code, address, address_detail, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, user.id, address.label, address.recipientName, address.phone, address.postalCode, address.address, address.addressDetail, makeDefault ? 1 : 0));
    await env.DB.batch(statements);
    return json({ address: publicAddress(await env.DB.prepare("SELECT * FROM member_addresses WHERE id = ?").bind(id).first()) }, 201);
  }

  const memberAddressMatch = path.match(/^\/member\/addresses\/([^/]+)$/);
  if (memberAddressMatch && request.method === "PATCH") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    const address = validAddress(body);
    if (!address) return json({ error: "배송지 정보를 확인해 주세요." }, 400);
    const stored = await env.DB.prepare("SELECT id FROM member_addresses WHERE id = ? AND user_id = ?").bind(memberAddressMatch[1], user.id).first();
    if (!stored) return json({ error: "배송지를 찾을 수 없습니다." }, 404);
    const statements = [];
    if (address.isDefault) statements.push(env.DB.prepare("UPDATE member_addresses SET is_default = 0 WHERE user_id = ?").bind(user.id));
    statements.push(env.DB.prepare("UPDATE member_addresses SET label = ?, recipient_name = ?, phone = ?, postal_code = ?, address = ?, address_detail = ?, is_default = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(address.label, address.recipientName, address.phone, address.postalCode, address.address, address.addressDetail, address.isDefault ? 1 : 0, memberAddressMatch[1], user.id));
    await env.DB.batch(statements);
    return json({ address: publicAddress(await env.DB.prepare("SELECT * FROM member_addresses WHERE id = ?").bind(memberAddressMatch[1]).first()) });
  }

  if (memberAddressMatch && request.method === "DELETE") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    await env.DB.prepare("DELETE FROM member_addresses WHERE id = ? AND user_id = ?").bind(memberAddressMatch[1], user.id).run();
    return json({ ok: true });
  }

  if (path === "/members" && request.method === "GET") {
    if (!user || user.role !== "admin") return json({ error: "관리자 권한이 필요합니다." }, 403);
    const result = await env.DB.prepare("SELECT id, login_id, role, created_at FROM users ORDER BY created_at DESC").all();
    const members = await Promise.all((result.results || []).map(async (member) => ({
      id: member.id,
      loginId: member.login_id,
      role: member.role,
      createdAt: member.created_at,
      addresses: await addressList(env, member.id),
    })));
    return json({ members });
  }
  if (path === "/auth/login" && request.method === "POST") {
    let user = await env.DB.prepare("SELECT * FROM users WHERE login_id = ?").bind(body.loginId || "").first();
    const isInitialAdminLogin = body.loginId === (env.ADMIN_LOGIN_ID || "geulrara")
      && typeof env.ADMIN_INITIAL_PASSWORD === "string"
      && body.password === env.ADMIN_INITIAL_PASSWORD;
    if (isInitialAdminLogin && !user) {
      const { hash, salt } = await hashPassword(body.password);
      const id = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO users (id, login_id, password_hash, password_salt, role) VALUES (?, ?, ?, ?, 'admin')").bind(id, body.loginId, hash, salt).run();
      user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
    } else if (isInitialAdminLogin && user && user.role !== "admin") {
      const { hash, salt } = await hashPassword(body.password);
      await env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ?, role = 'admin' WHERE id = ?").bind(hash, salt, user.id).run();
      user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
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
