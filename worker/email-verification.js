import { digest } from "./auth.js";

const failure = (error, status) => Response.json({ error }, { status });
export function normalizedEmail(value) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(email) ? email : "";
}

export async function sendAccountEmail(env, email, subject, html, text) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject, html, text }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    console.error("Resend rejected email:", response.status, error.name);
    throw new Error("Email delivery request failed");
  }
}
export async function emailVerification(env, body, send) {
  const email = normalizedEmail(body?.email);
  if (!email) return failure("이메일 주소를 확인해 주세요.", 400);
  const db = env.DB;
  const now = Date.now();
  if (send) {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return failure("이메일 발송 설정이 준비되지 않았습니다.", 503);
    const challenge = crypto.randomUUID();
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const saved = await db.prepare(`INSERT INTO signup_codes(email,challenge,code_hash,sent) VALUES(?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET challenge=excluded.challenge,code_hash=excluded.code_hash,sent=excluded.sent,attempts=0,proof=NULL
      WHERE signup_codes.sent <= ? RETURNING challenge`).bind(email, challenge, await digest(challenge + code), now, now-60000).first();
    if (!saved) return failure("인증번호는 1분 후 다시 요청할 수 있습니다.", 429);
    try {
      await sendAccountEmail(env, email, "온레터 회원가입 인증번호", env.signupHtml.replaceAll("{{{verificationCode}}}", code), "인증번호: " + code + " (10분 이내 입력)");
    } catch {
      await db.prepare("DELETE FROM signup_codes WHERE challenge=?").bind(challenge).run();
      return failure("인증번호를 보내지 못했습니다. 다시 시도해 주세요.", 502);
    }
    return Response.json({challenge});
  }
  if (typeof body.challenge !== "string" || !/^\d{6}$/.test(body.code)) return failure("6자리 인증번호를 입력해 주세요.",400);
  const proof = crypto.randomUUID();
  const row = await db.prepare(`UPDATE signup_codes SET attempts=attempts+1,proof=CASE WHEN code_hash=? THEN ? ELSE NULL END
    WHERE email=? AND challenge=? AND sent>? AND attempts<5 AND proof IS NULL RETURNING proof`)
    .bind(await digest(body.challenge + body.code),await digest(proof),email,body.challenge,now-600000).first();
  return row?.proof ? Response.json({proof}) : failure("인증번호가 틀렸거나 만료되었습니다. 번호를 확인하거나 다시 요청해 주세요.",400);
}
