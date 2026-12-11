import signupHtml from "../mail/sign-up.html";
import welcomeHtml from "../mail/join.html";
import { paymentRequest } from "./payments.js";
import { invitationRequest } from "./invitations.js";
import { apiRequest } from "./api.js";
export { PaymentOrder } from "./payments.js";
export { Invitation } from "./invitations.js";

const corsHeaders = (origin, env) => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGINS.split(",").map((value) => value.trim()).includes(origin) ? origin : "",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "DELETE, GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Credentials": "true",
  "Vary": "Origin",
});

function json(data, status, origin, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin, env) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }
    if (!env.ALLOWED_ORIGINS.split(",").map((value) => value.trim()).includes(origin)) {
      return json({ error: "Origin is not allowed." }, 403, origin, env);
    }
    if (request.method === "GET" && url.pathname.startsWith("/user/")) {
      return publicInvitation(request, env, url);
    }
    const handler = url.pathname.startsWith("/api/") ? apiRequest
      : url.pathname.startsWith("/payments/") ? paymentRequest
      : url.pathname.startsWith("/invitations/") ? invitationRequest : null;
    if (handler && (request.method === "POST" || request.method === "PATCH" || request.method === "DELETE" || (handler === apiRequest && request.method === "GET"))) {
      const response = await handler(request, handler === apiRequest ? { ...env, signupHtml, welcomeHtml } : env, url.pathname.replace(/^\/api/, ""));
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders(origin, env))) headers.set(key, value);
      headers.set("Cache-Control", "no-store");
      return new Response(response.body, { status: response.status, headers });
    }
    if (url.pathname !== "/geocode" || request.method !== "GET") {
      return json({ error: "Not found." }, 404, origin, env);
    }

    const query = url.searchParams.get("query")?.trim();
    if (!query || query.length > 180) {
      return json({ error: "A query between 1 and 180 characters is required." }, 400, origin, env);
    }
    if (!env.NAVER_MAP_CLIENT_ID || !env.NAVER_MAP_CLIENT_SECRET) {
      return json({ error: "Naver Maps credentials are not configured." }, 500, origin, env);
    }

    const response = await fetch(
      `https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=${encodeURIComponent(query)}`,
      {
        headers: {
          Accept: "application/json",
          "x-ncp-apigw-api-key-id": env.NAVER_MAP_CLIENT_ID,
          "x-ncp-apigw-api-key": env.NAVER_MAP_CLIENT_SECRET,
        },
        signal: AbortSignal.timeout(4000),
      },
    ).catch(() => null);
    if (!response) {
      return json({ error: "Naver Geocoding is unreachable." }, 502, origin, env);
    }
    if (!response.ok) {
      return json({ error: "Naver Geocoding request failed.", status: response.status }, response.status, origin, env);
    }
    const payload = await response.json().catch(() => null);
    if (!Array.isArray(payload?.addresses)) {
      return json({ error: "Naver Geocoding returned an invalid response." }, 502, origin, env);
    }

    return json(
      {
        addresses: payload.addresses.slice(0, 8).map((address) => ({
          roadAddress: address.roadAddress,
          jibunAddress: address.jibunAddress,
          address: address.address,
          x: address.x,
          y: address.y,
        })),
      },
      200,
      origin,
      env,
    );
  },
};

async function publicInvitation(request, env, url) {
  if (!env.DB) return new Response("D1 is not configured.", { status: 503 });
  const match = url.pathname.match(/^\/user\/(wedding|birthday|gathering)\/([0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2})\/?$/);
  if (!match) return new Response("Invitation not found.", { status: 404 });
  const invitation = await env.DB.prepare("SELECT * FROM invitations WHERE category = ? AND published_at = ? AND expires_at > datetime('now')").bind(match[1], match[2]).first();
  if (!invitation) return new Response("Invitation not found.", { status: 404 });
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" })[char]);
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(invitation.title)}</title><style>body{margin:0;background:#f7f8f2;color:#263d34;font-family:Arial,sans-serif}.guest{width:min(680px,calc(100% - 32px));margin:0 auto;padding:12vh 0}.card{padding:42px 28px;background:#fff;border:1px solid #e5e7df;border-radius:20px;text-align:center}.eyebrow{color:#788179;font-size:12px;letter-spacing:.12em}.names{font-size:32px}.message{white-space:pre-line;line-height:1.8}.meta{margin-top:28px;padding-top:22px;border-top:1px solid #e5e7df;line-height:1.8}</style></head><body><main class="guest"><article class="card"><p class="eyebrow">YOU ARE INVITED</p><h1>${escapeHtml(invitation.title)}</h1><p class="names">${escapeHtml(invitation.names)}</p><p>${escapeHtml(invitation.event_date.replace("T", " "))}<br>${escapeHtml(invitation.venue)}</p><p class="message">${escapeHtml(invitation.message)}</p><div class="meta"><b>${escapeHtml(invitation.venue)}</b><br>${escapeHtml(invitation.address)}</div></article></main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
