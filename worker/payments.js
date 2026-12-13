import { currentUser } from "./auth.js";

const orderIdPattern = /^[a-f0-9-]{36}$/;
const paymentApi = "https://api.tosspayments.com/v1/payments";

export async function paymentRequest(request, env, path) {
  if (!["/payments/orders", "/payments/confirm"].includes(path)) {
    return Response.json({ error: "지원하지 않는 결제 요청입니다." }, { status: 404 });
  }
  const clientMode = /^(test|live)_gck_/.exec(env.TOSS_CLIENT_KEY)?.[1];
  const secretMode = /^(test|live)_gsk_/.exec(env.TOSS_SECRET_KEY)?.[1];
  if (!clientMode || clientMode !== secretMode) {
    return Response.json({ error: "결제 서비스가 아직 설정되지 않았습니다." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "잘못된 결제 요청입니다." }, { status: 400 });
  }

  if (path === "/payments/orders") {
    const user = await currentUser(request, env);
    if (body.product === "postcard-print") {
      if (![100, 200, 300, 400, 500].includes(body.quantity)) {
        return Response.json({ error: "제작 수량은 100장부터 500장까지 100장 단위로 선택해 주세요." }, { status: 400 });
      }
      return Response.json({ error: "실물 초대장 제작 결제는 아직 준비 중입니다." }, { status: 503 });
    }
    const postcard = body.product === "postcard";
    const id = postcard ? body.postcardThemeId ?? 4 : body.themeId;
    const theme = await env.DB.prepare("SELECT id,name,COALESCE(sale_price,price) AS price FROM themes LEFT JOIN theme_discounts ON theme_id=id WHERE id=? AND kind=? AND active=1").bind(String(id), postcard ? "postcard" : "invitation").first();
    const product = theme && { ...(postcard ? { product: "postcard" } : { themeId: Number(theme.id) }), amount: theme.price, orderName: theme.name };
    if (!product) return Response.json({ error: "상품을 찾을 수 없습니다." }, { status: 400 });
    const orderId = crypto.randomUUID();
      return env.PAYMENT_ORDERS.getByName(orderId).fetch("https://order.internal/create", {
      method: "POST",
        body: JSON.stringify({ orderId, ownerId: user?.id || null, customerName: body.customerName || "", customerPhone: body.customerPhone || "", shippingAddress: body.shippingAddress || "", ...product }),
    });
  }

  if (typeof body.orderId !== "string" || !orderIdPattern.test(body.orderId)) {
    return Response.json({ error: "잘못된 주문번호입니다." }, { status: 400 });
  }
  return env.PAYMENT_ORDERS.getByName(body.orderId).fetch("https://order.internal/confirm", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export class PaymentOrder {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const body = await request.json();
    const path = new URL(request.url).pathname;
    if (path === "/invitation") {
      const order = await this.state.storage.get("order");
      const allowed = order?.status === "DONE" && Number.isInteger(order.themeId) &&
        order.themeId === body.themeId && order.token === body.token;
      return new Response(null, { status: allowed ? 204 : 403 });
    }
    if (path === "/create") {
      const token = crypto.randomUUID();
      await this.state.storage.put("order", { ...body, token });
      return Response.json({
        ...body,
        token,
        clientKey: this.env.TOSS_CLIENT_KEY,
        testMode: this.env.TOSS_CLIENT_KEY.startsWith("test_"),
      }, { status: 201 });
    }

    return this.state.blockConcurrencyWhile(async () => {
      const order = await this.state.storage.get("order");
      if (!order || order.token !== body.token) {
        return Response.json({ error: "이 브라우저에서 생성한 주문을 찾을 수 없습니다." }, { status: 404 });
      }
      const { paymentKey, amount } = body;
      if (order.amount !== amount || typeof paymentKey !== "string" || !paymentKey || paymentKey.length > 200 ||
          (order.paymentKey && order.paymentKey !== paymentKey)) {
        return Response.json({ error: "결제 정보가 주문과 일치하지 않습니다." }, { status: 400 });
      }

      const result = () => Response.json({
        orderId: order.orderId, themeId: order.themeId, product: order.product, status: order.status,
      });
      if (order.status === "DONE") return result();
      const headers = { Authorization: "Basic " + btoa(this.env.TOSS_SECRET_KEY + ":"), "Content-Type": "application/json" };
      const lookup = () => fetch(`${paymentApi}/orders/${order.orderId}`, { headers, signal: AbortSignal.timeout(7000) });
      try {
        let response;
        if (order.paymentKey) {
          response = await lookup();
        } else {
          response = await fetch(`${paymentApi}/confirm`, {
            method: "POST",
            headers: { ...headers, "Idempotency-Key": order.orderId },
            body: JSON.stringify({ paymentKey, orderId: order.orderId, amount }),
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok && (response.status >= 500 || (await response.clone().json().catch(() => null))?.code === "ALREADY_PROCESSED_PAYMENT")) {
            response = await lookup();
          }
        }
        if (!response.ok) {
          return Response.json({ error: "결제 상태를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요." }, { status: 502 });
        }
        const payment = await response.json();
        if (payment.orderId !== order.orderId || payment.paymentKey !== paymentKey || payment.totalAmount !== order.amount) {
          return Response.json({ error: "결제 승인 정보가 주문과 일치하지 않습니다." }, { status: 409 });
        }
        if (!["DONE", "WAITING_FOR_DEPOSIT", "CANCELED", "PARTIAL_CANCELED", "ABORTED", "EXPIRED"].includes(payment.status)) {
          return Response.json({ error: "결제 승인이 완료되지 않았습니다. 다시 확인해 주세요." }, { status: 502 });
        }
        order.status = payment.status;
        order.paymentKey = paymentKey;
        await this.state.storage.put("order", order);
        if (this.env.DB && (order.product === "postcard-print" || order.product === "postcard") && order.status === "DONE") {
          if (order.product === "postcard-print") {
            await this.env.DB.prepare("INSERT OR REPLACE INTO orders (id, owner_id, product, amount, status, customer_name, customer_phone, shipping_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(order.orderId, order.ownerId || null, order.product, order.amount, "PAYMENT_COMPLETE", order.customerName || "", order.customerPhone || "", order.shippingAddress || "").run();
          }
          if (order.ownerId) {
            await this.env.DB.prepare("CREATE TABLE IF NOT EXISTS postcard_illustration_quotas (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, used_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
            await this.env.DB.prepare("INSERT INTO postcard_illustration_quotas (user_id, used_count, updated_at) VALUES (?, 0, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET used_count = 0, updated_at = datetime('now')").bind(order.ownerId).run();
          }
        }
        return result();
      } catch {
        return Response.json({ error: "결제 승인 응답을 받지 못했습니다. 다시 확인해 주세요." }, { status: 502 });
      }
    });
  }
}
