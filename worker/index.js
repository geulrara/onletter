import { paymentRequest } from "./payments.js";
export { PaymentOrder } from "./payments.js";

const corsHeaders = (origin, env) => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGINS.split(",").map((value) => value.trim()).includes(origin) ? origin : "",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
    if (url.pathname.startsWith("/payments/") && request.method === "POST") {
      const response = await paymentRequest(request, env, url.pathname);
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
