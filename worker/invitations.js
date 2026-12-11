const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const limits = { names: 60, title: 80, date: 16, venue: 100, address: 180, message: 1500 };
const invalid = (status) => Response.json({ error: "Invitation unavailable." }, { status });
import { currentUser } from "./auth.js";

export async function invitationRequest(request, env, path) {
  const action = path.split("/").pop();
  if (!["create", "update", "read"].includes(action)) return invalid(404);
  const body = await request.json().catch(() => null);
  if (!body || !uuid.test(body.id ?? "")) return invalid(400);
  if (action === "read" && env.DB) {
    const stored = await env.DB.prepare("SELECT * FROM invitations WHERE id = ? AND expires_at > datetime('now')").bind(body.id).first();
    if (stored) return Response.json({ theme: stored.theme_id, names: stored.names, title: stored.title, date: stored.event_date, venue: stored.venue, address: stored.address, message: stored.message, expiresAt: stored.expires_at });
  }
  if (action === "create") {
    if (!uuid.test(body.paymentToken ?? "")) return invalid(403);
    const response = await env.PAYMENT_ORDERS.getByName(body.id).fetch("https://order.internal/invitation", {
      method: "POST",
      body: JSON.stringify({ token: body.paymentToken, themeId: body.invitation?.theme }),
    });
    if (!response.ok) return invalid(403);
  }
  const response = await env.INVITATIONS.getByName(body.id).fetch(`https://invitation.internal/${action}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (response.ok && action === "create" && env.DB) {
    const invitation = body.invitation;
    const result = await response.clone().json().catch(() => ({}));
    const user = await currentUser(request, env);
    const category = invitation.category || (invitation.theme === 2 ? "birthday" : invitation.theme === 3 ? "gathering" : "wedding");
    const publishedAt = invitation.publishedAt || new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    await env.DB.prepare("INSERT OR REPLACE INTO invitations (id, owner_id, category, published_at, theme_id, names, title, event_date, venue, address, message, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(body.id, user?.id || null, category, publishedAt, invitation.theme, invitation.names, invitation.title, invitation.date, invitation.venue, invitation.address || "", invitation.message, result.expiresAt || new Date(Date.now() + 86400000).toISOString()).run();
  }
  return response;
}

export class Invitation {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const action = new URL(request.url).pathname;
    const { secret, invitation } = await request.json();
    return this.state.blockConcurrencyWhile(async () => {
      const storage = this.state.storage;
      const saved = await storage.get("invitation");
      const now = Date.now();
      if (saved && saved.deleteAt <= now) await storage.deleteAll();
      if (action === "/read") {
        if (!saved || saved.eventAt <= now) return invalid(404);
        return Response.json({ ...saved.data, expiresAt: new Date(saved.eventAt).toISOString() });
      }
      if (!uuid.test(secret ?? "")) return invalid(400);
      if (saved && (saved.secret !== secret || saved.eventAt <= now)) return invalid(404);
      if (!saved && action === "/update") return invalid(404);
      if (!invitation || (!Number.isSafeInteger(invitation.theme) || invitation.theme < 0)) return invalid(400);

      const data = { theme: invitation.theme };
      for (const [field, max] of Object.entries(limits)) {
        const value = invitation[field];
        if (typeof value !== "string" || value.length > max || (field !== "address" && !value.trim())) return invalid(400);
        data[field] = value.trim();
      }
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data.date)) return invalid(400);
      const eventAt = Date.parse(`${data.date}:00+09:00`);
      if (!Number.isFinite(eventAt) || eventAt <= now ||
          new Date(eventAt + 9 * 3600000).toISOString().slice(0, 16) !== data.date) return invalid(400);
      const deleteAt = Date.parse(`${data.date.slice(0, 10)}T00:00:00+09:00`) + 86400000;
      await storage.setAlarm(deleteAt);
      await storage.put("invitation", { data, secret, eventAt, deleteAt });
      return Response.json({ expiresAt: new Date(eventAt).toISOString() });
    });
  }

  async alarm() {
    await this.state.blockConcurrencyWhile(async () => {
      const saved = await this.state.storage.get("invitation");
      if (!saved) return;
      if (saved.deleteAt > Date.now()) await this.state.storage.setAlarm(saved.deleteAt);
      else await this.state.storage.deleteAll();
    });
  }
}
