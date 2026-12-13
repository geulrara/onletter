import { createSession, currentUser, digest, hashPassword, sessionCookie } from "./auth.js";
import { generateIllustration } from "./postcard-illustration.js";

import { sendAccountEmail, emailVerification, normalizedEmail } from "./email-verification.js";

const idPattern = /^[A-Za-z0-9_-]{6,15}$/;
const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d\s])\S{8,16}$/;
const phonePattern = /^01[016789]\d{8}$/;
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });

function normalizePhone(value) {
  return String(value ?? "").replace(/\D/g, "");
}

function hasSequentialOrRepeatedChars(password) {
  if (/(.)\1\1/.test(password)) return true;
  for (let i = 0; i <= password.length - 3; i++) {
    const slice = password.slice(i, i + 3);
    const isDigits = /^\d{3}$/.test(slice);
    const isLetters = /^[A-Za-z]{3}$/.test(slice);
    if (!isDigits && !isLetters) continue;
    const normalized = slice.toLowerCase();
    const d1 = normalized.charCodeAt(1) - normalized.charCodeAt(0);
    const d2 = normalized.charCodeAt(2) - normalized.charCodeAt(1);
    if ((d1 === 1 && d2 === 1) || (d1 === -1 && d2 === -1)) return true;
  }
  return false;
}

function containsPersonalInfo(password, email = "", phone = "") {
  const lower = String(password || "").toLowerCase();
  const normalizedEmailValue = String(email || "").trim().toLowerCase();
  const localPart = normalizedEmailValue.split("@")[0] || "";
  if (normalizedEmailValue && lower.includes(normalizedEmailValue)) return true;
  if (localPart.length >= 3 && lower.includes(localPart)) return true;
  const digits = normalizePhone(phone);
  if (digits.length >= 4) {
    if (lower.includes(digits)) return true;
    const middle = digits.length === 11 ? digits.slice(3, 7) : "";
    const last = digits.length >= 8 ? digits.slice(-4) : "";
    if ((middle && lower.includes(middle)) || (last && lower.includes(last))) return true;
  }
  return false;
}

function passwordValidationError(password, { email = "", phone = "" } = {}) {
  if (typeof password !== "string" || !password) return "비밀번호를 입력해 주세요.";
  if (!passwordPattern.test(password)) return "영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.";
  if (hasSequentialOrRepeatedChars(password)) return "보안상 연속되거나 동일한 문자는 3자 이상 쓸 수 없어요.";
  if (containsPersonalInfo(password, email, phone)) return "이메일이나 휴대폰 번호가 포함된 비밀번호는 사용할 수 없어요.";
  return null;
}

const dbSetupCache = new WeakMap();

function runDbInitOnce(env, key, initFn) {
  let cache = dbSetupCache.get(env.DB);
  if (!cache) {
    cache = new Map();
    dbSetupCache.set(env.DB, cache);
  }
  if (!cache.has(key)) {
    const promise = Promise.resolve()
      .then(initFn)
      .catch((error) => {
        cache.delete(key);
        throw error;
      });
    cache.set(key, promise);
  }
  return cache.get(key);
}

function ensureAuthExtraTables(env) {
  return runDbInitOnce(env, "authExtra", () =>
    env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS member_phones (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        phone TEXT NOT NULL
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS phone_verification_codes (
        phone TEXT PRIMARY KEY,
        challenge TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        request_count INTEGER NOT NULL DEFAULT 1,
        window_start INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        proof TEXT,
        verified_at INTEGER
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS referral_codes (
        code TEXT PRIMARY KEY,
        expires_at TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS member_referrals (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        referral_code TEXT NOT NULL REFERENCES referral_codes(code),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
      env.DB.prepare(`INSERT OR IGNORE INTO referral_codes (code, expires_at, active) VALUES
        ('ONLETTER2026', '2099-12-31T23:59:59Z', 1),
        ('WELCOME10', '2099-12-31T23:59:59Z', 1),
        ('EXPIRED2025', '2025-12-31T23:59:59Z', 1)`),
    ]),
  );
}

async function checkReferralCode(env, rawCode) {
  const normalized = String(rawCode ?? "").trim().toUpperCase();
  if (!normalized) return { valid: true, code: "" };
  await ensureAuthExtraTables(env);
  const row = await env.DB.prepare("SELECT code, expires_at, active FROM referral_codes WHERE upper(code) = ?").bind(normalized).first();
  if (!row) return { valid: false, status: 404, error: "유효하지 않은 추천인 코드예요. 코드를 다시 확인해 주세요." };
  if (!row.active || (row.expires_at && Date.parse(row.expires_at) <= Date.now())) {
    return { valid: false, status: 400, error: "사용 기간이 만료된 추천인 코드예요." };
  }
  return { valid: true, code: row.code, message: "추천인 코드가 적용되었어요. (가입 완료 시 혜택 지급)" };
}

function requireDb(env) {
  if (!env.DB) throw new Error("D1 binding DB is not configured.");
}

const MAX_ILLUSTRATION_CHANGES = 3;

function ensureIllustrationQuotaTable(env) {
  return runDbInitOnce(env, "illustrationQuota", () =>
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS postcard_illustration_quotas (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      used_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`).run(),
  );
}

async function readIllustrationQuota(env, userId) {
  await ensureIllustrationQuotaTable(env);
  const row = await env.DB.prepare("SELECT used_count FROM postcard_illustration_quotas WHERE user_id = ?").bind(userId).first();
  const used = Math.max(0, Number(row?.used_count || 0));
  return { limit: MAX_ILLUSTRATION_CHANGES, used, remaining: Math.max(0, MAX_ILLUSTRATION_CHANGES - used) };
}

function ensureMemberTables(env) {
  return runDbInitOnce(env, "memberTables", async () => {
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
  });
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

function validPassword(value, context) {
  return passwordValidationError(value, context) === null;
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
  if (path === "/postcard/illustration/quota" && request.method === "GET") {
    if (!user) return json({ error: "로그인 후 이용할 수 있습니다.", authenticated: false, limit: MAX_ILLUSTRATION_CHANGES, used: 0, remaining: 0 }, 401);
    return json({ authenticated: true, ...(await readIllustrationQuota(env, user.id)) });
  }
  if (path === "/postcard/illustration" && request.method === "POST") {
    if (!user) return json({ error: "로그인 후 이미지를 생성할 수 있습니다." }, 401);
    const quota = await readIllustrationQuota(env, user.id);
    if (quota.remaining <= 0) {
      return json({
        error: `한 계정당 사진 변경은 최대 ${MAX_ILLUSTRATION_CHANGES}회까지 가능합니다. 엽서 제작 결제 후 다시 ${MAX_ILLUSTRATION_CHANGES}회 변경할 수 있습니다.`,
        ...quota,
      }, 429);
    }
    const generation = await generateIllustration(body, env);
    if (!generation.ok) return generation;
    const generated = await generation.json();
    await env.DB.prepare(
      "INSERT INTO postcard_illustration_quotas (user_id, used_count, updated_at) VALUES (?, 1, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET used_count = used_count + 1, updated_at = datetime('now')",
    ).bind(user.id).run();
    const updated = await readIllustrationQuota(env, user.id);
    return json({ ...generated, ...updated });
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
  if (path === "/auth/id/check" && request.method === "GET") {
    const loginId = new URL(request.url).searchParams.get("loginId") || "";
    if (!idPattern.test(loginId)) {
      return json({ available: false, error: "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요." }, 400);
    }
    if (loginId === (env.ADMIN_LOGIN_ID || "geulrara")) {
      return json({ available: false, error: "이미 사용 중인 아이디예요." }, 409);
    }
    const existing = await env.DB.prepare("SELECT 1 FROM users WHERE login_id = ?").bind(loginId).first();
    if (existing) return json({ available: false, error: "이미 사용 중인 아이디예요." }, 409);
    return json({ available: true, message: "사용 가능한 아이디예요." });
  }
  if (path === "/auth/email/check" && request.method === "GET") {
    const rawEmail = new URL(request.url).searchParams.get("email") || "";
    const email = normalizedEmail(rawEmail);
    if (!email) {
      return json({ available: false, error: "올바른 이메일 형식이 아니에요. (예: name@email.com)" }, 400);
    }
    const existing = await env.DB.prepare("SELECT 1 FROM member_emails WHERE lower(email) = ?").bind(email).first();
    if (existing) {
      return json({ available: false, error: "이미 가입된 이메일이에요. 로그인을 진행해 주세요." }, 409);
    }
    return json({ available: true, message: "사용 가능한 이메일이에요." });
  }
  if (path === "/auth/referral/check" && request.method === "GET") {
    const code = new URL(request.url).searchParams.get("code") || "";
    const result = await checkReferralCode(env, code);
    return result.valid
      ? json({ valid: true, code: result.code, message: result.message || "" })
      : json({ valid: false, error: result.error }, result.status);
  }
  if (path === "/auth/phone/send" && request.method === "POST") {
    await ensureAuthExtraTables(env);
    const phone = normalizePhone(body?.phone);
    if (!phonePattern.test(phone)) {
      return json({ error: "올바른 휴대폰 번호 11자리를 입력해 주세요." }, 400);
    }
    const now = Date.now();
    const existing = await env.DB.prepare("SELECT request_count, window_start FROM phone_verification_codes WHERE phone = ?").bind(phone).first();
    const withinWindow = existing && now - Number(existing.window_start || 0) < 600000;
    if (withinWindow && Number(existing.request_count || 0) >= 5) {
      return json({ error: "인증 요청 한도를 초과했어요. 10분 뒤에 다시 시도해 주세요." }, 429);
    }
    const requestCount = withinWindow ? Number(existing.request_count || 0) + 1 : 1;
    const windowStart = withinWindow ? Number(existing.window_start) : now;
    const challenge = crypto.randomUUID();
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const expiresAt = now + 180000;
    await env.DB.prepare(
      `INSERT INTO phone_verification_codes (phone, challenge, code_hash, expires_at, request_count, window_start, attempts, proof, verified_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL)
       ON CONFLICT(phone) DO UPDATE SET
         challenge = excluded.challenge,
         code_hash = excluded.code_hash,
         expires_at = excluded.expires_at,
         request_count = excluded.request_count,
         window_start = excluded.window_start,
         attempts = 0,
         proof = NULL,
         verified_at = NULL`,
    ).bind(phone, challenge, await digest(challenge + code), expiresAt, requestCount, windowStart).run();
    return json({
      challenge,
      expiresInSeconds: 180,
      ...(env.SMS_API_KEY ? {} : { simulationCode: code }),
    });
  }
  if (path === "/auth/phone/verify" && request.method === "POST") {
    await ensureAuthExtraTables(env);
    const phone = normalizePhone(body?.phone);
    const challenge = String(body?.challenge || "");
    const code = String(body?.code || "").trim();
    if (!phonePattern.test(phone)) {
      return json({ error: "올바른 휴대폰 번호 11자리를 입력해 주세요." }, 400);
    }
    const row = await env.DB.prepare("SELECT * FROM phone_verification_codes WHERE phone = ? AND challenge = ?").bind(phone, challenge).first();
    if (!row || Number(row.expires_at) <= Date.now()) {
      return json({ error: "인증 유효시간이 지났어요. 인증번호를 다시 받아 주세요." }, 400);
    }
    if (!/^\d{6}$/.test(code) || (await digest(challenge + code)) !== row.code_hash) {
      await env.DB.prepare("UPDATE phone_verification_codes SET attempts = attempts + 1 WHERE phone = ?").bind(phone).run();
      return json({ error: "인증번호가 일치하지 않아요. 문자를 다시 확인해 주세요." }, 400);
    }
    const proof = crypto.randomUUID();
    await env.DB.prepare("UPDATE phone_verification_codes SET proof = ?, verified_at = ? WHERE phone = ?").bind(await digest(proof), Date.now(), phone).run();
    return json({ proof, message: "휴대폰 인증이 완료되었어요." });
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
    await ensureAuthExtraTables(env);
    if (body.loginId === (env.ADMIN_LOGIN_ID || "geulrara")) return json({error:"이미 사용 중인 아이디예요."},409);
    const existingLogin = await env.DB.prepare("SELECT 1 FROM users WHERE login_id = ?").bind(body.loginId).first();
    if (existingLogin) return json({ error: "이미 사용 중인 아이디예요." }, 409);
    const rawEmail = String(body.email || "").trim();
    if (!rawEmail) return json({ error: "이메일 주소를 입력해 주세요." }, 400);
    const email = normalizedEmail(rawEmail);
    if (!email) return json({ error: "올바른 이메일 형식이 아니에요. (예: name@email.com)" }, 400);
    const existingEmail = await env.DB.prepare("SELECT 1 FROM member_emails WHERE lower(email) = ?").bind(email).first();
    if (existingEmail) return json({ error: "이미 가입된 이메일이에요. 로그인을 진행해 주세요." }, 409);

    const phone = normalizePhone(body.phone);
    if (!phone) return json({ error: "본인 명의의 휴대폰 번호를 입력해 주세요." }, 400);
    if (!phonePattern.test(phone)) return json({ error: "올바른 휴대폰 번호 11자리를 입력해 주세요." }, 400);
    const phoneProof = typeof body.phoneProof === "string" ? body.phoneProof : "";
    if (phoneProof.length !== 36) return json({ error: "휴대폰 인증을 완료해 주세요." }, 400);
    const phoneRow = await env.DB.prepare("SELECT proof, verified_at FROM phone_verification_codes WHERE phone = ?").bind(phone).first();
    if (!phoneRow || phoneRow.proof !== (await digest(phoneProof)) || Date.now() - Number(phoneRow.verified_at || 0) > 600000) {
      return json({ error: "인증 유효시간이 지났어요. 인증번호를 다시 받아 주세요." }, 400);
    }

    const passwordError = passwordValidationError(body.password, { email, phone });
    if (passwordError) return json({ error: passwordError }, 400);
    if (!body.passwordConfirmation) return json({ error: "비밀번호를 한 번 더 입력해 주세요." }, 400);
    if (body.password !== body.passwordConfirmation) return json({ error: "입력하신 비밀번호와 일치하지 않아요." }, 400);

    const referral = await checkReferralCode(env, body.referralCode);
    if (!referral.valid) return json({ error: referral.error }, referral.status);

    const { hash, salt } = await hashPassword(body.password);
    const id = crypto.randomUUID();
    const statements = [
      env.DB.prepare("INSERT INTO users (id, login_id, password_hash, password_salt) VALUES (?, ?, ?, ?)").bind(id, body.loginId, hash, salt),
      env.DB.prepare("INSERT INTO member_emails (user_id, email) VALUES (?, ?)").bind(id, email),
      env.DB.prepare("INSERT INTO member_phones (user_id, phone) VALUES (?, ?)").bind(id, phone),
      env.DB.prepare("DELETE FROM phone_verification_codes WHERE phone = ?").bind(phone),
    ];
    if (referral.code) {
      statements.push(env.DB.prepare("INSERT INTO member_referrals (user_id, referral_code) VALUES (?, ?)").bind(id, referral.code));
    }
    try {
      await env.DB.batch(statements);
    } catch {
      return json({ error: "이미 사용 중인 아이디예요." }, 409);
    }
    const welcomeMailAccepted = env.RESEND_API_KEY && env.EMAIL_FROM
      ? await sendAccountEmail(env, email, "온레터 가입이 완료되었습니다", env.welcomeHtml, "온레터 가입이 완료되었습니다.").then(() => true, () => false)
      : false;
    const session = await createSession(id, env);
    return json({ welcomeMailAccepted, user: { id, loginId: body.loginId, role: "user" } }, 201, { "Set-Cookie": sessionCookie(session.token) });
  }

  if (path === "/member/profile" && request.method === "GET") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    return json({ user: { id: user.id, loginId: user.login_id, role: user.role }, addresses: await addressList(env, user.id) });
  }

  if (path === "/member/password" && request.method === "PATCH") {
    if (!user) return json({ error: "로그인이 필요합니다." }, 401);
    await ensureAuthExtraTables(env);
    const memberEmail = await env.DB.prepare("SELECT email FROM member_emails WHERE user_id = ?").bind(user.id).first();
    const memberPhone = await env.DB.prepare("SELECT phone FROM member_phones WHERE user_id = ?").bind(user.id).first();
    const passwordError = passwordValidationError(body.newPassword, {
      email: memberEmail?.email || "",
      phone: memberPhone?.phone || "",
    });
    if (passwordError) return json({ error: passwordError }, 400);
    if (body.newPassword !== body.newPasswordConfirmation) return json({ error: "입력하신 비밀번호와 일치하지 않아요." }, 400);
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
