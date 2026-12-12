const themes = new Map();
const themeTemplates = new Map();
const themeModules = window.OnletterThemeModules || {};
const invitationStorageKey = "onletter-invites";
const maximumTimerDelay = 2147483647;
let current = 0,
  filter = "all",
  editId = null;
let invitationCleanupTimer = null;
let guestExpiryTimer = null;
const modal = document.getElementById("modal");
let favorites = JSON.parse(localStorage.getItem("onletter-favorites") || "[]");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const money = (n) => "₩" + n.toLocaleString("ko-KR");
function invitationExpiry(dateValue) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateValue || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const eventDate = new Date(year, month, day);
  if (eventDate.getFullYear() !== year || eventDate.getMonth() !== month || eventDate.getDate() !== day) return null;
  return new Date(year, month, day + 1);
}
function invitationExpiresAt(invitation) {
  if (typeof invitation?.expiresAt === "string") {
    const storedExpiry = new Date(invitation.expiresAt);
    if (Number.isFinite(storedExpiry.getTime())) return storedExpiry;
  }
  return invitationExpiry(invitation?.date);
}
function isInvitationExpired(invitation, now = Date.now()) {
  const expiresAt = invitationExpiresAt(invitation);
  return Boolean(expiresAt && expiresAt.getTime() <= now);
}
function cleanExpiredInvitations() {
  if (invitationCleanupTimer !== null) window.clearTimeout(invitationCleanupTimer);
  invitationCleanupTimer = null;
  const stored = localStorage.getItem(invitationStorageKey);
  if (!stored) return;

  let invitations;
  try {
    invitations = JSON.parse(stored);
    if (!Array.isArray(invitations)) throw new TypeError("Saved invitations must be an array.");
  } catch (error) {
    console.error("Could not read saved invitations for expiry cleanup.", error);
    toast("저장된 초대장 데이터를 확인하지 못했습니다.");
    return;
  }

  const now = Date.now();
  const activeInvitations = invitations.filter((invitation) => !isInvitationExpired(invitation, now));
  if (activeInvitations.length !== invitations.length) {
    if (activeInvitations.length) localStorage.setItem(invitationStorageKey, JSON.stringify(activeInvitations));
    else localStorage.removeItem(invitationStorageKey);
  }

  const nextExpiry = activeInvitations
    .map(invitationExpiresAt)
    .filter((expiry) => expiry && expiry.getTime() > now)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  if (nextExpiry) {
    const delay = Math.min(maximumTimerDelay, Math.max(0, nextExpiry.getTime() - now));
    invitationCleanupTimer = window.setTimeout(cleanExpiredInvitations, delay);
  }
}
function art(t, d) {
  const template = themeTemplates.get(t.id);
  if (!template) throw new Error(`Missing HTML template for theme ${t.id}`);
  const markup = template
    .replace(/\{\{title\}\}/g, esc(t.title))
    .replace(/\{\{flower\}\}/g, esc(t.flower))
    .replace(/\{\{names\}\}/g, esc(d?.names || "아름 그리고 다운"))
    .replace(/\{\{date\}\}/g, esc(d?.date ?? "2027. 05. 22. SAT 12:00"))
    .replace(/\{\{venue\}\}/g, () => esc(d?.venue ?? "소중한 당신을 초대합니다"));
  const module = themeModules[t.templateId];
  if (typeof module?.decorateArt === "function") return module.decorateArt(markup, t, esc);
  return markup;
}
function renderStandardOpening({ theme, data, heading, names }) {
  return `<div class="preview-subtitle"><div class="eyebrow">${esc(data.opening.eyebrow)}</div>
    <div class="flower" aria-hidden="true">${esc(theme.flower || "♡")}</div>
    <h3>${esc(heading)}</h3></div><p class="sample-names">${names.map(esc).join(" 그리고 ")}</p>
    <p>${esc(data.opening.message).replace(/\r?\n/g, "<br>")}</p>
    <p>${esc(data.opening.date)}</p>`;
}
function renderHeroThemes() {
  const newMount = document.getElementById("hero-new-theme");
  if (!newMount) return;

  const tagged = (tag) => (theme) => String(theme.tag || "").trim().toUpperCase() === tag;
  const newThemes = Array.from(themes.values())
    .filter(theme => theme.active === 1 && tagged("NEW")(theme))
    .sort((a, b) => Number(b.id) - Number(a.id));

  if (!newThemes.length) {
    newMount.hidden = true;
    return;
  }

  let activeIndex = 0;
  const showTheme = (theme) => {
    newMount.innerHTML = art(theme);
    newMount.dataset.themeId = String(theme.id);
  };
  showTheme(newThemes[activeIndex]);

  if (newThemes.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.setInterval(() => {
    if (document.hidden) return;
    activeIndex = (activeIndex + 1) % newThemes.length;
    newMount.classList.add("is-transitioning");
    window.setTimeout(() => {
      showTheme(newThemes[activeIndex]);
      window.requestAnimationFrame(() => newMount.classList.remove("is-transitioning"));
    }, 350);
  }, 5000);
}
function themePrice(theme) {
  return theme.sale_price == null ? money(theme.price) : `<del aria-label="정가">${money(theme.price)}</del> <strong class="sale-price" aria-label="할인가">${money(theme.sale_price)}</strong>`;
}
function render() {
  const list = Array.from(themes.values()).filter(
    (t) => t.active === 1 && (filter === "all" || (filter === "saved" ? favorites.includes(t.id) : t.cat === filter)),
  );
  document.getElementById("cards").innerHTML = list.length
    ? list
        .map(
          (t) =>
            `<article class="card"><div class="thumb ${t.style === "photo-invite" ? "" : t.style}" data-preview-theme="${t.id}" role="button" tabindex="0" aria-label="${esc(t.name)} 미리보기">${t.tag ? `<span class="badge">${t.tag}</span>` : ""}<button class="heart" data-favorite-theme="${t.id}" aria-label="${esc(t.name)} 찜하기" aria-pressed="${favorites.includes(t.id)}">${favorites.includes(t.id) ? "♥" : "♡"}</button>${art(t)}</div><div class="card-info"><h3>${esc(t.name)}</h3><p>${t.en} · ${t.cat === "wedding" ? "웨딩" : t.cat === "baby" ? "돌잔치" : "파티 · 모임"}</p><span class="price">${themePrice(t)}</span><button class="preview-btn" data-preview-theme="${t.id}">미리보기</button></div></article>`,
        )
        .join("")
    : filter !== "saved" ? "<p>등록된 테마가 없습니다.</p>" : "<p>아직 찜한 테마가 없어요. 마음에 드는 테마의 하트를 눌러보세요.</p>";
}
function favorite(id) {
  favorites = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
  localStorage.setItem("onletter-favorites", JSON.stringify(favorites));
  render();
}
function show(title, html) {
  document.getElementById("mtitle").textContent = title;
  document.getElementById("mbody").innerHTML = html;
  if (!modal.open) modal.showModal();
}
function layout(html) {
  return `<div class="workflow"><div class="preview-panel">${art(themes.get(current))}</div><div>${html}</div></div>`;
}
function checkoutLayout(html) {
  const source = document.getElementById("preview-page");
  const width = source?.getBoundingClientRect().width || 480;
  const templateId = themes.get(current).templateId;
  return `<div class="workflow checkout-workflow" style="--checkout-page-width:${width}px"><div class="checkout-frame"><div class="preview-device checkout-phone" data-theme="${templateId}" tabindex="0" role="region" aria-label="완성된 초대장 스크롤 미리보기"></div></div><div>${html}</div></div>`;
}
function paymentSessionKey(themeId) {
  return `onletter-payment-${themeId}`;
}

async function callPaymentApi(path, body) {
  const api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]')?.content.trim();
  if (!api) throw new Error("결제 서버가 아직 설정되지 않았습니다.");
  const response = await fetch(`${api.replace(/\/$/, "")}/payments/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(28000),
  }).catch(() => {
    throw new Error("결제 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "결제 요청을 처리하지 못했습니다.");
  return result;
}

async function checkout() {
  const themeId = current;
  if (resumeCheckout(themeId)) return;
  const draft = { names: invitationPreviewNames().join(" 그리고 "), address: invitationPreview.location.address };
  const theme = themes.get(themeId);
  show(
    "결제하기",
    checkoutLayout(
      `<h3>${esc(theme.name)}</h3><p class="notice" id="checkout-status" role="status">결제 위젯을 불러오는 중입니다.</p><div id="payment-methods"></div><div id="payment-agreement"></div><button class="primary cta wide" type="button" id="request-payment" disabled>결제하기</button>`,
    ),
  );
  modal.addEventListener("close", () => {
    const source = document.getElementById("preview-page");
    if (source?.querySelector(".preview-guestbook")) renderPreviewContent();
  }, { once: true });
  const phone = modal.querySelector(".checkout-phone");
  previewSections.forEach((title, index) => {
    const page = document.createElement("article");
    page.className = "preview-page" + (index ? " preview-page--top-aligned" : "");
    page.setAttribute("aria-label", title);
    phone.append(page);
    renderPreviewContent(page, index, true);
    page.querySelectorAll(".preview-cover-upload,.preview-cover-input,[data-preview-upload],.preview-gallery-input,[data-remove-photo]").forEach(control => control.remove());
    page.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
  });
  if (window.gsap && window.IntersectionObserver && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        window.gsap.from(Array.from(target.children), {
          y: 32, opacity: 0, duration: 0.65, stagger: 0.1, ease: "power2.out",
        });
      }
    }, { root: phone, threshold: 0.01 });
    phone.querySelectorAll(":scope > article").forEach(page => observer.observe(page));
    modal.addEventListener("close", () => observer.disconnect(), { once: true });
  }
  const status = document.getElementById("checkout-status");
  const button = document.getElementById("request-payment");
  try {
    const { loadSdk } = await import("./payment-sdk.js");
    const TossPayments = await loadSdk();
    if (!button.isConnected || !modal.open) return;
    const order = await callPaymentApi("orders", { themeId });
    if (!button.isConnected || !modal.open) return;
    const widgets = TossPayments(order.clientKey).widgets({ customerKey: TossPayments.ANONYMOUS });
    await widgets.setAmount({ currency: "KRW", value: order.amount });
    if (!button.isConnected || !modal.open) return;
    await Promise.all([
      widgets.renderPaymentMethods({ selector: "#payment-methods", variantKey: "DEFAULT" }),
      widgets.renderAgreement({ selector: "#payment-agreement", variantKey: "AGREEMENT" }),
    ]);
    status.textContent = order.testMode ? "테스트 결제입니다. 실제로 청구되지 않습니다." : "";
    button.textContent = `${money(order.amount)} 결제하기`;
    button.disabled = false;
    button.onclick = async () => {
      button.disabled = true;
      const success = new URL(location.pathname, location.origin);
      success.searchParams.set("theme", themeId);
      const failure = new URL(success);
      success.searchParams.set("payment", "success");
      failure.searchParams.set("payment", "fail");
      try {
        sessionStorage.setItem(paymentSessionKey(themeId), JSON.stringify({ orderId: order.orderId, token: order.token, draft }));
        await widgets.requestPayment({
          orderId: order.orderId,
          orderName: order.orderName,
          successUrl: success.href,
          failUrl: failure.href,
        });
      } catch {
        status.textContent = "결제 요청이 완료되지 않았습니다. 다시 시도해 주세요.";
        button.disabled = false;
      }
    };
  } catch (error) {
    status.textContent = error.message || "결제 위젯을 열지 못했습니다.";
  }
}

function resumeCheckout(themeId) {
  const params = new URLSearchParams(location.search);
  const outcome = params.get("payment");
  const key = paymentSessionKey(themeId);
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem(key) || "null");
  } catch {
    sessionStorage.removeItem(key);
  }
  const cleanReturnUrl = () => {
    const url = new URL(location.href);
    for (const name of ["payment", "paymentKey", "orderId", "amount", "code", "message"]) {
      url.searchParams.delete(name);
    }
    history.replaceState(null, "", url);
  };
  if (outcome === "fail") {
    cleanReturnUrl();
    if (session && !session.confirmation && params.get("orderId") === session.orderId) {
      sessionStorage.removeItem(key);
    }
    show("결제 미완료", '<p role="status">결제가 완료되지 않았습니다. 미리보기에서 다시 시도할 수 있습니다.</p>');
    return true;
  }
  if (outcome === "success") {
    const orderId = params.get("orderId");
    if (!session || orderId !== session.orderId) {
      cleanReturnUrl();
      show("결제 확인", '<p role="alert">이 브라우저에서 시작한 결제 정보를 찾지 못했습니다.</p>');
      return true;
    }
    session.confirmation = { orderId, paymentKey: params.get("paymentKey"), amount: Number(params.get("amount")), token: session.token };
    sessionStorage.setItem(key, JSON.stringify(session));
    cleanReturnUrl();
  }
  if (!session?.confirmation) return;

  const confirm = async () => {
    show("결제 확인", '<p id="payment-result" role="status">결제 상태를 확인하고 있습니다.</p><button class="primary wide" type="button" id="retry-confirmation" hidden>다시 확인</button>');
    const status = document.getElementById("payment-result");
    const retry = document.getElementById("retry-confirmation");
    try {
      const result = await callPaymentApi("confirm", session.confirmation);
      if (result.status === "DONE" && result.themeId === themeId && result.orderId === session.orderId) {
        if (!status.isConnected || !modal.open) return;
        current = themeId;
        editId = null;
        editor(session.draft, result.orderId, session.token);
        return;
      }
      status.textContent = result.status === "WAITING_FOR_DEPOSIT"
        ? "입금 대기 중입니다. 입금 후 결제 상태를 다시 확인해 주세요."
        : "결제가 완료되지 않았습니다.";
      if (result.status !== "WAITING_FOR_DEPOSIT") {
        sessionStorage.removeItem(key);
        return;
      }
    } catch (error) {
      status.textContent = error.message || "결제 상태를 확인하지 못했습니다.";
    }
    retry.hidden = false;
    retry.onclick = confirm;
  };
  confirm();
  return true;
}
async function invitationApi(action, body) {
  const api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]')?.content.trim();
  const response = await fetch(`${api.replace(/\/$/, "")}/invitations/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (response.status === 404 && action === "read") return null;
  if (!response.ok) throw new Error("초대장을 저장하거나 불러오지 못했습니다.");
  return response.json();
}

function editor(d = {}, paidOrderId = null, paymentToken = null) {
  const id = editId || paidOrderId || crypto.randomUUID();
  const action = d.editSecret ? "update" : "create";
  const secret = d.editSecret || crypto.randomUUID();
  const theme = current;
  const legacy = !paidOrderId && !d.editSecret;
  show(
    "초대장 정보 입력",
    `<div class="flow-label">${editId ? "초대장 수정" : "결제 완료"} · ${esc(themes.get(current).name)}</div><form id="editor"><div class="fields"><label class="field">주인공 이름 *<input name="names" required maxlength="60" value="${esc(d.names || "")}" placeholder="예: 아름 그리고 다운"></label><label class="field">초대장 제목 *<input name="title" required maxlength="80" value="${esc(d.title || "")}" placeholder="예: 저희 결혼합니다"></label><label class="field">행사 날짜와 시간 *<input name="date" type="datetime-local" required value="${esc(d.date || "")}"></label><label class="field">행사 장소 *<input name="venue" required maxlength="100" value="${esc(d.venue || "")}" placeholder="예: 그랜드 하우스 가든홀"></label></div><label class="field">상세 주소<input name="address" maxlength="180" value="${esc(d.address || "")}" placeholder="찾아오실 주소를 입력해주세요"></label><label class="field">초대의 말 *<textarea name="message" required maxlength="1500" rows="4" placeholder="함께해 주시면 더없이 행복하겠습니다.">${esc(d.message || "")}</textarea></label><label class="checks"><input type="checkbox" required> 초대장 링크를 가진 사람이 입력한 내용을 볼 수 있음을 확인했습니다.</label><p class="notice">공유에 필요한 정보만 입력해주세요. 주민등록번호, 계좌번호 등 민감한 정보는 입력하지 마세요. 초대장은 한국 시간 기준 입력한 행사 시각에 공개가 종료되고, 다음 날 00:00에 제작 정보가 파기됩니다.</p><button class="primary wide" type="submit">초대장 완성하고 링크 발급</button></form>`,
  );
  document.getElementById("editor").onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const eventAt = Date.parse(`${d.date}:00+09:00`);
    if (!Number.isFinite(eventAt) || eventAt <= Date.now()) {
      toast("현재보다 늦은 행사 날짜와 시간을 입력해 주세요.");
      return;
    }
    d.theme = theme;
    d.category = themes.get(theme)?.cat === "baby" ? "birthday" : themes.get(theme)?.cat === "party" ? "gathering" : "wedding";
    d.owner = sessionStorage.getItem("onletter-user") || "guest";
    const publishedAt = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    d.publishedAt = d.publishedAt || publishedAt;
    d.publishedPath = `user/${d.category}/${d.publishedAt}/?id=${id}`;
    d.sourcePath = `user/${d.category}/${d.publishedAt}/index.html`;
    const submit = e.submitter || e.target.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      d.expiresAt = legacy
        ? invitationExpiry(d.date).toISOString()
        : (await invitationApi(action, { id, secret, paymentToken, invitation: d })).expiresAt;
    } catch {
      toast("초대장을 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return;
    } finally {
      submit.disabled = false;
    }
    d.id = id;
    if (!legacy) d.editSecret = secret;
    let list = JSON.parse(localStorage.getItem("onletter-invites") || "[]");
    list = list.filter((x) => x.id !== d.id);
    list.unshift(d);
    localStorage.setItem(invitationStorageKey, JSON.stringify(list));
    if (paidOrderId) sessionStorage.removeItem(paymentSessionKey(d.theme));
    cleanExpiredInvitations();
    complete(d);
  };
}
function link(d) {
  if (d.publishedPath) {
    const api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
      ? "http://127.0.0.1:8787"
      : document.querySelector('meta[name="payment-api-url"]')?.content.trim();
    if (api) return `${api.replace(/\/$/, "")}/${d.publishedPath}`;
  }
  const url = new URL(document.getElementById("theme-preview") ? "./index.html" : location.pathname, location.href);
  url.hash = d.editSecret ? "invitation=" + d.id : "invite=" + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  return url.href;
}
function complete(d) {
  if (!d.expiresAt) {
    const expiresAt = invitationExpiry(d.date);
    if (expiresAt) d.expiresAt = expiresAt.toISOString();
  }
  const url = link(d);
  const publicPath = d.publishedPath || "user/wedding/YYYY-MM-DD_HH-mm/index.html";
  show(
    "초대장이 완성되었어요",
    `<div class="invite-complete"><div class="flower">❧</div><h2>이제, 마음을 전할 시간.</h2><p class="desc">${esc(d.names)}님의 체험 초대장이 준비됐어요.</p><div class="linkbox">${esc(url.slice(0, 95))}…</div><div class="share-actions"><button class="primary" id="copy">링크 복사</button><a class="outline" href="${esc(url)}" target="_blank" rel="noopener">초대장 열기</a></div><p class="notice">초대장은 설정된 공개 종료 시각 이후 열 수 없습니다.<br>내 초대장에서 만료 전까지 수정할 수 있어요.</p></div>`,
  );
  document.getElementById("copy").onclick = () =>
    navigator.clipboard
      .writeText(url)
      .then(() => toast("초대장 링크를 복사했어요."))
      .catch(() => {
        show(
          "링크 복사",
          `<textarea class="share-link" readonly>${esc(url)}</textarea><p>링크를 선택해 복사해주세요.</p>`,
        );
      });
}
function myInvites() {
  if (!sessionStorage.getItem("onletter-user")) {
    location.assign("./account/index.html");
    return;
  }
  cleanExpiredInvitations();
  const list = JSON.parse(localStorage.getItem(invitationStorageKey) || "[]");
  show(
    "내 초대장",
    list.length
      ? list
          .map(
            (d) =>
              `<div class="saved-item"><div><strong>${esc(d.names)}</strong><p class="notice">${esc(d.title)} · ${esc(d.date.replace("T", " "))}</p></div><div><button class="outline" data-saved-id="${esc(d.id)}">링크</button> <button class="outline" data-saved-id="${esc(d.id)}" data-edit>수정</button></div></div>`,
          )
          .join("")
      : '<p class="desc">아직 만든 초대장이 없어요. 마음에 드는 테마를 골라 시작해보세요.</p>',
  );
}
function openSaved(id, edit) {
  cleanExpiredInvitations();
  const d = JSON.parse(localStorage.getItem(invitationStorageKey) || "[]").find((x) => x.id === id);
  if (!d) return;
  current = d.theme;
  editId = d.id;
  edit ? editor(d) : complete(d);
}
function toast(s) {
  const el = document.getElementById("toast");
  el.textContent = s;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2500);
}
function showExpiredInvitation() {
  document.title = "초대장이 만료되었습니다 — 온레터";
  document.getElementById("app").innerHTML =
    '<article class="guest"><div class="eyebrow">ON LETTER</div><h1>초대장이 만료되었습니다</h1><p>공개 기간이 끝났거나 이 초대장을 찾을 수 없습니다.</p><a class="outline" href="./index.html#themes">온레터 메인으로</a></article>';
}
async function guest() {
  if (guestExpiryTimer !== null) window.clearTimeout(guestExpiryTimer);
  guestExpiryTimer = null;
  const hash = location.hash;
  const published = hash.startsWith("#invitation=");
  if (!published && !hash.startsWith("#invite=")) return;
  try {
    const d = published
      ? await invitationApi("read", { id: hash.slice(12) })
      : JSON.parse(decodeURIComponent(escape(atob(hash.slice(8)))));
    if (location.hash !== hash) return;
    if (!d) {
      showExpiredInvitation();
      return;
    }
    if (!themes.get(d.theme) || !d.names || !d.title) throw Error();
    const expiresAt = invitationExpiresAt(d);
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      showExpiredInvitation();
      return;
    }
    if (expiresAt) {
      const delay = Math.min(maximumTimerDelay, Math.max(0, expiresAt.getTime() - Date.now()));
      guestExpiryTimer = window.setTimeout(() => {
        if (expiresAt.getTime() <= Date.now()) showExpiredInvitation();
        else guest();
      }, delay);
    }
    document.title = d.names + "님의 초대장";
    const restorePath = sessionStorage.getItem("onletter-public-path");
    if (restorePath) {
      sessionStorage.removeItem("onletter-public-path");
      history.replaceState({}, "", restorePath);
    }
    document.getElementById("app").innerHTML =
      `<article class="guest${d.theme === 3 ? " guest-night" : ""}"><div class="eyebrow">YOU ARE INVITED</div><div class="flower">${themes.get(d.theme).flower || "♡"}</div><h1>${esc(d.title)}</h1><h2>${esc(d.names)}</h2><p>${esc(d.date.replace("T", " "))}<br>${esc(d.venue)}</p><section><p>${esc(d.message)}</p></section><section><h3>오시는 길</h3><p>${esc(d.venue)}<br>${esc(d.address)}</p>${d.address ? `<a class="outline" target="_blank" rel="noopener" href="https://map.naver.com/p/search/${encodeURIComponent(d.address)}">지도에서 보기</a>` : ""}</section><p class="notice">온레터 · 체험 초대장</p></article>`;
  } catch (error) {
    console.error("Could not display the invitation link.", error);
    toast("초대장 링크가 올바르지 않습니다.");
  }
}

const previewSections = ["인사말", "갤러리", "연락처", "오시는 길", "축의금", "방명록"];
const previewSectionLabels = ["인사말", "갤러리", "연락하기", "오시는 길", "축의금", "방명록"];
const maxPreviewPhotos = 8;
const previewPhotos = [
  {
    url: "https://images.unsplash.com/photo-1520854221256-17451cc331bf?q=80&w=2340&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D",
    alt: "웨딩을 기념하는 두 사람",
  },
  {
    url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=85",
    alt: "웨딩 갤러리 두 번째 사진",
  },
  {
    url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1200&q=85",
    alt: "웨딩을 축하하는 두 사람",
  },
  {
    url: "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=85",
    alt: "웨딩 부케와 반지",
  },
  {
    url: "https://images.unsplash.com/photo-1523438885200-e635ba2c371e?auto=format&fit=crop&w=1200&q=85",
    alt: "웨딩 파티 장식",
  },
  {
    url: "https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1200&q=85",
    alt: "웨딩 테이블 장식",
  },
];

let invitationPreview;
let previewGalleryResizeObserver;
const defaultPreviewNames = ["아름", "다운"];

function contactInputs(index, name = "") {
  const label = ["신랑", "신부"][index] || `연락처 ${index + 1} 이름`;
  return `<label class="field">${label}<input data-contact-name="${index}" maxlength="30" value="${esc(name)}"></label>
    <label class="field">전화번호<input type="tel" data-contact-phone="${index}" maxlength="20" placeholder="예) 010-1234-5678"></label>`;
}

function invitationPreviewNames() {
  return invitationPreview.values.map((value, index) => value.trim() || defaultPreviewNames[index]);
}

function preview(id) {
  current = id;
  editId = null;
  invitationPreview = {
    page: 0,
    photo: 0,
    coverPhoto: null,
    photos: previewPhotos.slice(0, 4).map((photo) => ({ ...photo })),
    photoCursor: 4,
    values: [...defaultPreviewNames],
    contacts: defaultPreviewNames.map(name => ({ name, phone: "" })),
    location: {
      venue: "아펠가모 광화문 B2 로스타뉴홀",
      address: "서울 종로구 종로1길 50",
      lat: 37.5746798,
      lng: 126.9791966,
    },
    guestbook: [],
  };
  const theme = themes.get(id);
  document.getElementById("preview-title").textContent = theme.name;
  document.title = `${theme.name} 미리보기 — 온레터`;
  document.getElementById("theme-preview").innerHTML = `
    <div class="preview-workspace">
      <div class="preview-stage">
        <div class="preview-frame">
          <div class="preview-device" data-theme="${id}">
            <article id="preview-page" class="preview-page" tabindex="0" aria-label="초대장 미리보기"></article>
          </div>
        </div>
        <div class="preview-controls" aria-label="초대장 페이지 이동">
          <button class="outline" id="preview-prev" type="button">이전</button>
          <span id="preview-count" role="status"></span>
          <button class="outline" id="preview-next" type="button">다음</button>
        </div>
      </div>
      <div class="preview-settings">
        <div class="preview-intro">
          <h3>${esc(theme.name)}</h3>
          <p class="notice" id="preview-name-help">이름을 입력하면 샘플 초대장에 바로 반영됩니다.</p>
          <nav class="preview-index" aria-label="미리보기 페이지 선택">
            ${previewSectionLabels.map((title, index) => `<button type="button" data-preview-page="${index}">${title}</button>`).join("")}
          </nav>
          <div id="preview-gallery-field" class="field" hidden>
            갤러리 사진
            <button class="preview-gallery-add" data-preview-upload type="button" aria-label="갤러리 사진 추가"><span aria-hidden="true"></span></button>
          </div>
          <div class="fields" id="preview-name-fields">
            ${defaultPreviewNames.map((name, index) => contactInputs(index, name)).join("")}
          </div>
          <button class="outline" type="button" id="preview-add-contact">연락처 추가</button>
          <div class="fields" id="preview-opening-fields">
            <label class="field">행사 날짜와 시간<input id="preview-datetime" type="datetime-local" value="2027-05-22T12:00"></label>
            <label class="field">초대 문구<input id="preview-greeting" value="${esc(theme.cover?.venue ?? theme.opening?.message ?? "")}"></label>
          </div>
          <div class="preview-address-field" hidden>
            <label class="field">주소<input id="preview-address" maxlength="180" value="서울 종로구 종로1길 50"></label>
            <button class="outline" id="preview-address-search" type="button">주소 검색</button>
          </div>
        </div>
        <div class="preview-actions">
          <button class="primary cta wide" type="button" id="preview-checkout"><span>이 테마로 만들기 · ${themePrice(theme)}</span></button>
        </div>
      </div>
    </div>`;
  document.querySelectorAll("[data-preview-page]").forEach((button) => {
    button.onclick = () => changePreviewPage(Number(button.dataset.previewPage));
  });
  document.getElementById("preview-checkout").onclick = checkout;
  document.getElementById("preview-opening-fields").oninput = (event) => {
    if (event.target.id === "preview-datetime") {
      const value = event.target.value;
      const weekday = value && new Date(value).toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
      invitationPreview.date = value && value.slice(0, 10).replaceAll("-", ". ") + ". " + weekday + " " + value.slice(11);
    } else {
      invitationPreview.greeting = event.target.value;
    }
    renderPreviewContent();
  };
  const contactFields = document.getElementById("preview-name-fields");
  contactFields.oninput = ({ target }) => {
    const index = Number(target.dataset.contactName ?? target.dataset.contactPhone);
    const contact = invitationPreview.contacts[index];
    if (target.hasAttribute("data-contact-name")) {
      contact.name = target.value;
      if (index < defaultPreviewNames.length) invitationPreview.values[index] = target.value;
    } else {
      contact.phone = target.value;
    }
    renderPreviewContent();
  };
  document.getElementById("preview-add-contact").onclick = () => {
    const index = invitationPreview.contacts.length;
    invitationPreview.contacts.push({ name: "", phone: "" });
    contactFields.insertAdjacentHTML("beforeend", contactInputs(index));
    contactFields.querySelector(`[data-contact-name="${index}"]`).focus();
  };
  document.getElementById("preview-address").oninput = (event) => {
    invitationPreview.location.address = event.target.value;
    invitationPreview.location.lat = null;
    invitationPreview.location.lng = null;
    if (invitationPreview.page === 3) renderPreviewContent();
  };
  document.getElementById("preview-address-search").onclick = openAddressSearch;
  document.getElementById("preview-prev").onclick = () => changePreviewPage(invitationPreview.page - 1);
  document.getElementById("preview-next").onclick = () => changePreviewPage(invitationPreview.page + 1);
  document.getElementById("preview-page").onkeydown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      changePreviewPage(invitationPreview.page + (event.key === "ArrowLeft" ? -1 : 1));
    }
  };
  changePreviewPage(0);
}

function changePreviewPage(index) {
  if (index < 0 || index >= previewSections.length) return;
  const direction = Math.sign(index - invitationPreview.page);
  invitationPreview.page = index;
  const previous = document.getElementById("preview-prev");
  const next = document.getElementById("preview-next");
  const addressField = document.querySelector(".preview-address-field");
  previous.disabled = index === 0;
  next.disabled = index === previewSections.length - 1;
  if (addressField) addressField.hidden = index !== 3;
  const showNames = [0, 2, 4].includes(index);
  document.getElementById("preview-name-help").hidden = !showNames;
  document.getElementById("preview-name-fields").hidden = !showNames;
  document.getElementById("preview-add-contact").hidden = !showNames;
  document.getElementById("preview-opening-fields").hidden = index !== 0;
  document.getElementById("preview-count").textContent =
    `${index + 1} / ${previewSections.length} · ${previewSections[index]}`;
  document.querySelectorAll("[data-preview-page]").forEach((button) => {
    if (Number(button.dataset.previewPage) === index) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  renderPreviewContent();
  const page = document.getElementById("preview-page");
  page.classList.toggle("preview-page--top-aligned", invitationPreview.page !== 0);
  if (invitationPreview.page === 3) initializePreviewMap(page);
  page.scrollTop = 0;
  if (invitationPreview.page !== 1) animatePreviewSlide(page, direction, 10);
  if (previous === document.activeElement && previous.disabled) next.focus();
  if (next === document.activeElement && next.disabled) previous.focus();
}

function renderPreviewContent(page = document.getElementById("preview-page"), section = invitationPreview.page, readOnly = false) {
  const rawNames = invitationPreviewNames();
  const names = rawNames.map(esc);
  const theme = themes.get(current);
  const module = themeModules[theme.templateId];
  const title = previewSections[section];
  if (!readOnly) document.getElementById("preview-gallery-field").hidden = section !== 1;
  const subtitle = (eyebrow, label) => `<div class="preview-subtitle"><div class="eyebrow">${eyebrow}</div><h3>${label}</h3></div>`;
  page.classList.toggle(
    "preview-page--photo-cover",
    section === 0 && Boolean(module && module.photoCover),
  );
  page.classList.toggle("preview-page--location", section === 3);
  page.classList.toggle("preview-page--opening", section === 0);
  for (const [property, color] of [["--card-bg",theme.background],["--card-ink",theme.ink]]) {
    if (section === 0 && color) page.style.setProperty(property,color);
    else page.style.removeProperty(property);
  }
  switch (section) {
    case 0:
      page.innerHTML = module.renderOpening({
        theme: module.photoCover ? { ...theme, cover: { ...theme.cover, date: invitationPreview.date ?? theme.cover.date, venue: invitationPreview.greeting ?? theme.cover.venue } } : theme,
        data: { ...theme, opening: { ...theme.opening, date: invitationPreview.date ?? theme.opening?.date, message: invitationPreview.greeting ?? theme.opening?.message } },
        heading: title,
        names: rawNames,
        art,
        renderStandardOpening,
      });
      if (typeof module.initializeOpening === "function") {
        module.initializeOpening(page, {
          state: invitationPreview,
          optimizeUploadedPhoto,
          renderPreviewContent,
          toast,
        });
      }
      break;
    case 1:
      page.innerHTML =
        subtitle("ON LETTER", title) +
        `<div class="preview-gallery-grid">${invitationPreview.photos
          .map(
            (photo, index) =>
              `<div class="preview-gallery-item"><button class="preview-gallery-open" data-preview-photo="${index}" type="button" aria-label="${esc(photo.alt)} 확대 보기"><img src="${esc(photo.url)}" alt="${esc(photo.alt)}" loading="lazy"></button><button class="preview-gallery-remove" data-remove-photo="${index}" type="button" aria-label="사진 ${index + 1} 삭제"><span aria-hidden="true"></span></button></div>`,
          )
          .join(
            "",
          )}</div><input class="preview-gallery-input" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" multiple aria-label="추가할 사진 선택">`;
      configurePreviewLightbox(page);
      if (!readOnly) configurePreviewGallery(page);
      break;
    case 2:
      page.innerHTML =
        `${subtitle("CONTACT", "연락처")}
        <p class="preview-section-lead">궁금한 점은 언제든 편하게 연락 주세요.</p>
        <ul class="preview-rows preview-contact-list">${invitationPreview.contacts.map(({ name, phone }, index) => {
          const number = phone.trim();
          const dial = number.replace(/[\s()-]/g, "");
          if (!name.trim() && !number && index >= defaultPreviewNames.length) return "";
          const call = /^\+?\d{7,15}$/.test(dial)
            ? `<a class="preview-inline-action" href="tel:${dial}">전화하기</a>`
            : '<button class="preview-inline-action" type="button" disabled>전화하기</button>';
          return `<li><div><strong>${esc(name.trim() || defaultPreviewNames[index] || "연락처")}</strong><span>${esc(number || "010-1234-5678")}</span></div>${call}</li>`;
        }).join("")}</ul>`;
      break;
    case 3:
      page.innerHTML =
        `${subtitle("LOCATION", "오시는 길")}
        <div class="preview-location-details">
          <p class="preview-location-venue">${esc(invitationPreview.location.venue)}</p>
          <p class="preview-location-address">${esc(invitationPreview.location.address)}</p>
        </div>
        <div class="preview-map" data-map-lat="${invitationPreview.location.lat}" data-map-lng="${invitationPreview.location.lng}" aria-label="${esc(invitationPreview.location.venue)} 위치 지도"></div>
        <div class="preview-transit" aria-label="교통 안내">
          <div class="preview-transit-item"><span class="preview-transit-icon" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="M10 4C7.25 4 5 6.25 5 9v12a6.012 6.012 0 003.531 5.469L6 29h2.344l2.031-2.031c.2.02.418.031.625.031h10c.207 0 .426-.012.625-.031L23.656 29H26l-2.531-2.531A6.012 6.012 0 0027 21V9c0-2.75-2.25-5-5-5zm0 2h12c1.32 0 2.438.828 2.844 2H7.156A2.992 2.992 0 0110 6zm-3 4h8v6H7zm10 0h8v6h-8zM7 18h18v3c0 2.219-1.781 4-4 4H11c-2.219 0-4-1.781-4-4zm3.5 2a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm11 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3z"></path></svg></span><div><strong>지하철</strong><p>[5호선] <b>광화문역</b> 2번 출구 도보 3분<br>[1호선] <b>종각역</b> 1번 출구 도보 8분</p></div></div>
          <div class="preview-transit-item"><span class="preview-transit-icon" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="M9 4C6.8 4 5 5.8 5 8v5H3v3h2v11c0 .55.45 1 1 1h3l.344-1h13.312L23 28h3c.55 0 1-.45 1-1V16h2v-3h-2V8c0-2.2-1.8-4-4-4zm0 2h14c1.117 0 2 .883 2 2H7c0-1.117.883-2 2-2zm-2 4h8v7H7zm10 0h8v7h-8zM7 19h18v6H7zm1 2v2h4v-2zm12 0v2h4v-2z"></path></svg></span><div><strong>버스</strong><p><b>광화문·종로1가 정류장</b> 하차<br>간선 101, 160, 260, 270</p></div></div>
          <div class="preview-transit-item"><span class="preview-transit-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M6 3h7a6 6 0 110 12H8v6H6V3zm2 2v8h5a4 4 0 100-8H8z"></path></svg></span><div><strong>주차안내</strong><p>건물 내 B3-B7 <b>2시간 무료주차</b><br>안내 데스크에서 <u>주차권</u> 수령</p></div></div>
        </div>`;
      break;
    case 4:
      page.innerHTML =
        `${subtitle("ACCOUNT", "마음 전하실 곳")}
        <p class="preview-section-lead">참석이 어려운 분들을 위해 계좌번호를 안내드립니다.</p>
        <ul class="preview-rows preview-account-list">${names.map((name, index) => `<li><strong>${name} · 예금주</strong><span>예시은행 000-••••-000${index + 1}</span><button class="preview-inline-action" data-copy-account="예시은행 000-••••-000${index + 1}" type="button">계좌번호 복사</button></li>`).join("")}</ul>
        `;
      configurePreviewAccounts(page);
      break;
    case 5:
      page.innerHTML =
        `${subtitle("GUESTBOOK", "축하의 마음을 남겨주세요")}
        <p class="preview-section-lead">두 분의 새로운 시작을 축복하는 따뜻한 마음을 남겨주세요.</p>
        <form class="preview-guestbook">
        <label>작성자<input name="author" maxlength="30" placeholder="이름을 입력해 주세요" required></label>
        <label>축하 메시지<textarea name="message" rows="3" maxlength="200" placeholder="축하 메시지를 남겨주세요" required></textarea></label>
        <button type="submit">축하 메시지 남기기</button>
      </form><p role="status" class="preview-guestbook-status">소중한 마음을 남겨주세요.</p>
      <ul class="preview-guestbook-entries"></ul>`;
      configurePreviewGuestbook(page);
      break;
  }
  if (section === 3) initializePreviewMap(page);
}

function loadNaverMaps(clientId, callback, required = "Service") {
  const waitForNaverModule = (attempt = 0) => {
    if (window.naver?.maps?.[required]) {
      callback();
      return;
    }
    if (attempt >= 50) {
      toast("네이버 주소 검색 API를 사용할 수 없습니다.");
      return;
    }
    window.setTimeout(() => waitForNaverModule(attempt + 1), 100);
  };
  if (window.naver?.maps?.[required]) {
    callback();
    return;
  }
  const existing = document.querySelector("script[data-naver-maps]");
  if (existing) {
    if (existing.dataset.loaded === "true") waitForNaverModule();
    else existing.addEventListener("load", () => waitForNaverModule(), { once: true });
    return;
  }
  const script = document.createElement("script");
  script.dataset.naverMaps = "true";
  script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}&submodules=geocoder`;
  script.onload = () => {
    script.dataset.loaded = "true";
    waitForNaverModule();
  };
  script.onerror = () => toast("네이버 지도 API를 불러오지 못했습니다.");
  document.head.appendChild(script);
}

function getNaverMapClientId() {
  return (
    window.NAVER_MAP_CLIENT_ID ||
    document.documentElement.dataset.naverMapClientId ||
    document.querySelector('meta[name="naver-map-client-id"]')?.content.trim()
  );
}

function getNaverGeocodeProxyUrl() {
  return (
    window.NAVER_GEOCODE_PROXY_URL ||
    document.querySelector('meta[name="naver-geocode-proxy-url"]')?.content.trim()
  );
}

function openAddressSearch() {
  const address = document.getElementById("preview-address")?.value || invitationPreview.location.address;
  openRoadAddressSearch(address, selectPreviewAddress);
}

function openRoadAddressSearch(initialAddress, onSelect) {
  const body = modal.querySelector("#mbody");
  modal.querySelector("#mtitle").textContent = "도로명 주소 검색";
  body.innerHTML = `
    <form class="address-search-form">
      <label class="field">도로명 주소<input name="query" type="search" maxlength="180" placeholder="예: &quot;종로1길 50&quot;" autocomplete="street-address" required></label>
      <button class="primary wide" type="submit">주소 검색</button>
    </form>
    <div class="address-search-results" role="status" aria-live="polite">도로명 주소를 검색해 주세요.</div>`;
  modal.showModal();
  const form = body.querySelector(".address-search-form");
  const input = form.querySelector("input");
  const results = body.querySelector(".address-search-results");
  input.value = initialAddress;
  form.onsubmit = (event) => {
    event.preventDefault();
    searchRoadAddresses(input.value, results, onSelect);
  };
  input.focus();
}

async function searchRoadAddresses(query, results, onSelect) {
  const address = query.trim();
  const clientId = getNaverMapClientId();
  const proxyUrl = getNaverGeocodeProxyUrl();
  if (!address) {
    results.textContent = "도로명 주소를 입력해 주세요.";
    return;
  }
  results.textContent = "주소를 검색하는 중입니다...";
  if (proxyUrl) {
    try {
      const response = await fetch(`${proxyUrl.replace(/\/$/, "")}/geocode?query=${encodeURIComponent(address)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const payload = await response.json();
        renderAddressResults(payload.addresses || [], results, onSelect);
        return;
      }
    } catch {
      // Try the browser SDK when the geocoding proxy is unavailable.
    }
  }
  if (!clientId) {
    results.textContent = "네이버 주소 검색을 사용할 수 없습니다.";
    return;
  }
  loadNaverMaps(clientId, () => {
    if (!window.naver?.maps?.Service) {
      results.textContent = "네이버 주소 검색 API를 사용할 수 없습니다.";
      return;
    }
    naver.maps.Service.geocode({ query: address }, (status, response) => {
      const addresses = response?.v2?.addresses || [];
      if (status === naver.maps.Service.Status.ERROR) {
        results.textContent = "주소 검색 API 인증에 실패했습니다. 네이버 클라우드 콘솔에 현재 웹 서비스 URL을 등록해 주세요.";
        return;
      }
      if (status !== naver.maps.Service.Status.OK || !addresses.length) {
        results.textContent = "검색 결과가 없습니다. 도로명 주소를 다시 입력해 주세요.";
        return;
      }
      renderAddressResults(addresses, results, onSelect);
    });
  });
}

function renderAddressResults(addresses, results, onSelect) {
  if (!addresses.length) {
    results.textContent = "검색 결과가 없습니다. 도로명 주소를 다시 입력해 주세요.";
    return;
  }
  results.innerHTML = addresses
    .slice(0, 8)
    .map(
      (result, index) =>
        `<button class="address-search-result" type="button" data-address-result="${index}"><strong>${esc(result.roadAddress || result.jibunAddress || result.address)}</strong><span>${esc(result.jibunAddress || result.roadAddress || "")}</span></button>`,
    )
    .join("");
  results.querySelectorAll("[data-address-result]").forEach((button, index) => {
    button.onclick = () => onSelect(addresses[index]);
  });
}

function selectPreviewAddress(result) {
  const address = result.roadAddress || result.jibunAddress || result.address;
  const lat = Number.parseFloat(result.y);
  const lng = Number.parseFloat(result.x);
  if (!address || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    toast("검색 결과에서 지도 좌표를 찾을 수 없습니다.");
    return;
  }
  invitationPreview.location.address = address;
  invitationPreview.location.lat = lat;
  invitationPreview.location.lng = lng;
  const addressInput = document.getElementById("preview-address");
  if (addressInput) {
    addressInput.value = address;
    addressInput.disabled = true;
    addressInput.setAttribute("aria-disabled", "true");
  }
  modal.close();
  if (invitationPreview.page === 3) renderPreviewContent();
}

function geocodePreviewAddress() {
  const clientId = getNaverMapClientId();
  const address = invitationPreview.location.address.trim();
  if (!address) {
    toast("주소를 입력해 주세요.");
    return;
  }
  if (!clientId) {
    toast("네이버 지도 API 키를 연결해 주세요.");
    return;
  }
  loadNaverMaps(clientId, () => {
    if (!window.naver?.maps?.Service) {
      toast("네이버 주소 검색 API를 사용할 수 없습니다.");
      return;
    }
    naver.maps.Service.geocode({ query: address }, (status, response) => {
      if (status !== naver.maps.Service.Status.OK || !response.v2.addresses.length) {
        toast("입력한 주소의 위치를 찾지 못했습니다.");
        return;
      }
      const result = response.v2.addresses[0];
      invitationPreview.location.lat = Number(result.y);
      invitationPreview.location.lng = Number(result.x);
      renderPreviewContent();
      toast("주소 위치를 지도에 반영했습니다.");
    });
  });
}

function initializePreviewMap(page) {
  if (!page.classList.contains("preview-page--location")) return;
  const map = page.querySelector(".preview-map");
  if (!map || map.dataset.mapInitialized) return;
  map.dataset.mapInitialized = "true";
  const lat = Number(map.dataset.mapLat);
  const lng = Number(map.dataset.mapLng);
  const address = invitationPreview.location.address;
  const clientId = getNaverMapClientId();
  const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng);
  map.innerHTML = `<div class="preview-map-fallback" role="status"></div>
    <div class="preview-map-navi">
      <a href="https://map.naver.com/p/search/${encodeURIComponent(invitationPreview.location.address)}" target="_blank" rel="noopener noreferrer"><span><b class="preview-map-navi-icon preview-map-navi-icon--naver" aria-hidden="true">N</b>네이버 지도</span></a>
      <a href="https://map.kakao.com/link/search/${encodeURIComponent(invitationPreview.location.address)}" target="_blank" rel="noopener noreferrer"><span><b class="preview-map-navi-icon preview-map-navi-icon--kakao" aria-hidden="true">K</b>카카오 내비</span></a>
      <a href="tmap://search?name=${encodeURIComponent(invitationPreview.location.address)}"><span><b class="preview-map-navi-icon preview-map-navi-icon--tmap" aria-hidden="true">T</b>티맵</span></a>
    </div>`;
  const fallback = map.querySelector(".preview-map-fallback");
  if (!hasCoordinates) {
    fallback.textContent = "주소를 검색해 지도 위치를 선택해 주세요.";
    return;
  }
  const unavailable = () => {
    fallback.textContent = "지도를 불러올 수 없습니다. 아래의 길찾기 링크를 이용해 주세요.";
  };
  if (!clientId) return unavailable();
  fallback.textContent = "네이버 지도를 불러오는 중입니다.";
  const timeout = window.setTimeout(unavailable, 6500);
  loadNaverMaps(clientId, () => {
    if (!map.isConnected || !window.naver?.maps?.Map) return;
    const canvas = document.createElement("div");
    canvas.className = "preview-map-sdk";
    const viewport = document.createElement("div");
    viewport.className = "preview-map-viewport";
    canvas.append(viewport);
    map.append(canvas);
    try {
      const maps = window.naver.maps;
      const center = new maps.LatLng(lat, lng);
      const view = new maps.Map(viewport, { center, zoom: 16, scrollWheel: false });
      new maps.Marker({ map: view, position: center, title: address });
      const showLoadedMap = () => {
        if (!map.isConnected) return;
        const hasTiles = Array.from(canvas.querySelectorAll("img")).some(
          (image) => image.complete && image.naturalWidth >= 256 && image.naturalHeight >= 256,
        );
        if (!hasTiles) return;
        window.clearTimeout(timeout);
        canvas.removeEventListener("load", showLoadedMap, true);
        fallback.hidden = true;
        canvas.classList.add("preview-map-sdk--ready");
      };
      canvas.addEventListener("load", showLoadedMap, true);
      showLoadedMap();
    } catch {
      window.clearTimeout(timeout);
      canvas.remove();
      unavailable();
    }
  }, "Map");
}

function configurePreviewAccounts(page) {
  page.querySelectorAll("[data-copy-account]").forEach((button) => {
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copyAccount);
        toast("계좌번호를 복사했습니다.");
      } catch {
        toast("계좌번호 복사에 실패했습니다.");
      }
    };
  });
}

function configurePreviewLightbox(page) {
  const lightbox = document.getElementById("preview-lightbox");
  const photo = lightbox.querySelector(".preview-lightbox-image");
  const count = lightbox.querySelector(".preview-lightbox-count");
  function showPhoto(index) {
    const photos = invitationPreview.photos;
    if (!photos.length) return;
    invitationPreview.photo = (index + photos.length) % photos.length;
    const image = photos[invitationPreview.photo];
    photo.src = image.url;
    photo.alt = image.alt;
    count.textContent = `${invitationPreview.photo + 1} / ${photos.length}`;
  }

  page.querySelectorAll("[data-preview-photo]").forEach((button) => {
    button.onclick = () => {
      showPhoto(Number(button.dataset.previewPhoto));
      const frame = page.closest(".checkout-frame");
      const host = frame || page.parentElement;
      const surface = frame ? frame.querySelector(".checkout-phone") : page;
      host.append(lightbox);
      surface.inert = true;
      const checkoutDialog = frame?.closest("dialog");
      const closeViewer = () => lightbox.close();
      checkoutDialog?.addEventListener("close", closeViewer);
      lightbox.onclose = () => {
        checkoutDialog?.removeEventListener("close", closeViewer);
        surface.inert = false;
        document.body.append(lightbox);
        if (button.isConnected) button.focus({ preventScroll: true });
      };
      lightbox.show();
    };
  });
  lightbox.querySelector("[data-photo-previous]").onclick = () => showPhoto(invitationPreview.photo - 1);
  lightbox.querySelector("[data-photo-next]").onclick = () => showPhoto(invitationPreview.photo + 1);
  lightbox.querySelector("[data-photo-close]").onclick = () => lightbox.close();
  lightbox.onclick = (event) => {
    if (event.target === lightbox) lightbox.close();
  };
  lightbox.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      lightbox.close();
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      showPhoto(invitationPreview.photo + (event.key === "ArrowLeft" ? -1 : 1));
    }
  };
  showPhoto(invitationPreview.photo);
}

function configurePreviewGallery(page) {
  page.querySelectorAll("[data-remove-photo]").forEach((button) => {
    button.onclick = () => {
      invitationPreview.photos.splice(Number(button.dataset.removePhoto), 1);
      invitationPreview.photo = Math.min(invitationPreview.photo, invitationPreview.photos.length - 1);
      renderPreviewContent();
    };
  });
  const galleryGrid = page.querySelector(".preview-gallery-grid");
  previewGalleryResizeObserver?.disconnect();
  const syncGalleryRowHeight = () => {
    if (!galleryGrid) return;
    const columnWidth = (galleryGrid.getBoundingClientRect().width - 8) / 2;
    galleryGrid.style.setProperty("--preview-gallery-row-height", `${Math.max(120, columnWidth * 0.71)}px`);
  };
  syncGalleryRowHeight();
  if (galleryGrid && typeof ResizeObserver === "function") {
    previewGalleryResizeObserver = new ResizeObserver(syncGalleryRowHeight);
    previewGalleryResizeObserver.observe(galleryGrid);
  }
  const autoLoadTarget = galleryGrid.lastElementChild;
  let autoLoadObserver;
  const loadMorePreviewPhotos = () => {
    if (invitationPreview.photoCursor >= previewPhotos.length || invitationPreview.photos.length >= maxPreviewPhotos) return;
    autoLoadObserver?.disconnect();
    const availableSlots = maxPreviewPhotos - invitationPreview.photos.length;
    const nextPhotos = previewPhotos.slice(
      invitationPreview.photoCursor,
      invitationPreview.photoCursor + Math.min(2, availableSlots),
    );
    invitationPreview.photos.push(...nextPhotos.map((photo) => ({ ...photo })));
    invitationPreview.photoCursor += nextPhotos.length;
    renderPreviewContent();
  };
  if (autoLoadTarget) {
    autoLoadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMorePreviewPhotos();
      },
      { root: page, rootMargin: "180px 0px" },
    );
    autoLoadObserver.observe(autoLoadTarget);
  }
  const uploadInput = page.querySelector(".preview-gallery-input");
  const uploadButton = document.querySelector("#preview-gallery-field [data-preview-upload]");
  uploadButton.disabled = invitationPreview.photos.length >= maxPreviewPhotos;
  uploadButton.onclick = () => uploadInput.click();
  uploadInput.onchange = async () => {
    const files = Array.from(uploadInput.files);
    if (!files.length) return;
    if (files.some((file) => !/\.(jpe?g|png)$/i.test(file.name))) {
      toast("JPG, JPEG, PNG 형식의 이미지만 올릴 수 있어요.");
      uploadInput.value = "";
      return;
    }
    const availableSlots = maxPreviewPhotos - invitationPreview.photos.length;
    if (availableSlots <= 0) {
      toast(`사진은 최대 ${maxPreviewPhotos}장까지 추가할 수 있어요.`);
      uploadInput.value = "";
      return;
    }
    let uploadedCount = 0;
    let failedCount = 0;
    for (const file of files.slice(0, availableSlots)) {
      try {
        const url = await optimizeUploadedPhoto(file);
        invitationPreview.photos.push({ url, alt: "업로드한 사진" });
        uploadedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    const messages = [];
    if (files.length > availableSlots) messages.push(`사진은 최대 ${maxPreviewPhotos}장까지 추가할 수 있어요.`);
    if (failedCount) messages.push(`${failedCount}개 이미지를 처리하지 못했어요.`);
    if (messages.length) toast(messages.join(" "));
    uploadInput.value = "";
    if (uploadedCount) renderPreviewContent();
  };

}

async function optimizeUploadedPhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const outputType = /\.png$/i.test(file.name) ? "image/webp" : "image/jpeg";
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("이미지를 압축하지 못했습니다."))),
        outputType,
        0.82,
      );
    });
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("이미지를 읽지 못했습니다."));
      };
      reader.onerror = () => reject(reader.error || new Error("이미지를 읽지 못했습니다."));
      reader.readAsDataURL(blob);
    });
  } finally {
    bitmap.close();
  }
}

function configurePreviewGuestbook(page) {
  const entries = page.querySelector(".preview-guestbook-entries");
  function renderEntries() {
    entries.innerHTML = invitationPreview.guestbook
      .map(
        ({ author, message, date }, index) =>
          `<li class="preview-guestbook-entry"><div class="preview-guestbook-entry-meta"><span>${esc(date || "2026.12.07")}</span><button class="preview-guestbook-delete" type="button" data-guestbook-index="${index}" aria-label="${esc(author)}님의 방명록 삭제">×</button></div><strong>${esc(author)}</strong><p>${esc(message)}</p></li>`,
      )
      .join("");
  }
  entries.addEventListener("click", (event) => {
    const button = event.target.closest("[data-guestbook-index]");
    if (!button) return;
    invitationPreview.guestbook.splice(Number(button.dataset.guestbookIndex), 1);
    renderEntries();
    page.querySelector(".preview-guestbook-status").textContent = "방명록이 삭제됐습니다.";
  });
  page.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const author = form.elements.author.value.trim();
    const message = form.elements.message.value.trim();
    const status = page.querySelector(".preview-guestbook-status");
    if (!author || !message) {
      status.textContent = "작성자와 축하 메시지를 입력해 주세요.";
      return;
    }
    invitationPreview.guestbook.unshift({
      author,
      message,
      date: new Date().toISOString().slice(0, 10).replaceAll("-", "."),
    });
    form.reset();
    renderEntries();
    status.textContent = "미리보기 방명록에 메시지가 등록됐습니다.";
  };
  renderEntries();
}

function animatePreviewSlide(element, direction, distance) {
  if (!direction || !window.gsap) return;
  const gsap = window.gsap;
  gsap.killTweensOf(element);
  gsap.set(element, { clearProps: "transform,opacity" });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  gsap.from(element, {
    x: direction * distance,
    opacity: 0.45,
    duration: 0.32,
    ease: "power2.out",
    clearProps: "transform,opacity",
  });
}

function initializeStickyTabs() {
  const tabs = document.querySelector(".tabs");
  const steps = document.getElementById("how");
  const { gsap, ScrollTrigger } = window;
  if (!tabs || !steps || !gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const showTabs = () => {
    tabs.classList.add("is-sticky");
    if (reduceMotion) {
      gsap.set(tabs, { clearProps: "transform,opacity,visibility" });
      return;
    }
    gsap.fromTo(
      tabs,
      { y: -12, autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.22,
        ease: "power2.out",
        overwrite: true,
        clearProps: "transform,opacity,visibility",
      },
    );
  };
  const hideTabs = () => {
    if (reduceMotion) {
      tabs.classList.remove("is-sticky");
      gsap.set(tabs, { clearProps: "transform,opacity,visibility" });
      return;
    }
    gsap.to(tabs, {
      y: -12,
      autoAlpha: 0,
      duration: 0.16,
      ease: "power2.in",
      overwrite: true,
      clearProps: "transform,opacity,visibility",
      onComplete: () => tabs.classList.remove("is-sticky"),
    });
  };

  ScrollTrigger.create({
    trigger: tabs,
    start: "top top",
    endTrigger: steps,
    end: "top bottom",
    onEnter: showTabs,
    onEnterBack: showTabs,
    onLeave: hideTabs,
    onLeaveBack: hideTabs,
  });
}

async function initializeThemes() {
  const scriptUrl = document.currentScript.src;
  const url = new URL("themes.json", scriptUrl);
  const cards = document.getElementById("cards");
  const previewMount = document.getElementById("theme-preview");
  try {
    const [response, catalogRows] = await Promise.all([
      fetch(url),
      import("./catalog.js").then(({ loadCatalog }) => loadCatalog()),
    ]);
    if (!response.ok) throw new Error(`Theme request failed: ${response.status}`);
    const templates = await response.json();
    const requestedTheme = new URLSearchParams(location.search).get("theme");
    const data = catalogRows.filter(row => row.kind === "invitation" &&
      (!previewMount || (/^\d+$/.test(requestedTheme) && Number(row.id) === Number(requestedTheme)))).map(row => {
      const id = Number(row.id);
      const template = templates.find(t => t.id === id) || templates.find(t => t.cat === row.category);
      return { ...template, templateId:template.id, id, name:row.name, cat:row.category, price:row.price, sale_price:row.sale_price, background:row.background, ink:row.ink, active:row.active, tag:id === template.id ? template.tag : "", en:id === template.id ? template.en : "" };
    });
    const loadedThemes = await Promise.all(
      data.map(async (theme) => {
        const { data: dataFile, ...catalog } = theme;
        if (typeof dataFile !== "string" || !dataFile) throw new Error(`Theme data file is missing for ${theme.id}`);
        const module = themeModules[theme.templateId];
        if (!module || typeof module.renderOpening !== "function") {
          throw new Error(`Theme script is missing for ${theme.id}`);
        }
        const number = String(theme.templateId + 1).padStart(2, "0");
        const templateUrl = new URL(`../../themes/type_${number}.html`, scriptUrl);
        const dataUrl = new URL(dataFile, scriptUrl);
        const [dataResponse, templateResponse] = await Promise.all([fetch(dataUrl), fetch(templateUrl)]);
        if (!dataResponse.ok) throw new Error(`Theme data request failed: ${dataResponse.status}`);
        if (!templateResponse.ok) throw new Error(`Theme template request failed: ${templateResponse.status}`);
        const typeData = await dataResponse.json();
        if (!typeData || Number(typeData.id) !== theme.templateId) {
          throw new Error(`Theme data ID does not match theme ${theme.id}: ${dataUrl}`);
        }
        const template = (await templateResponse.text()).trim();
        if (!template) throw new Error(`Theme template is empty: ${templateUrl}`);
        return { theme: { ...typeData, ...catalog }, template };
      }),
    );
    for (const { theme, template } of loadedThemes) {
      themes.set(theme.id, theme);
      themeTemplates.set(theme.id, template);
    }
  } catch (error) {
    console.error(error);
    (previewMount || cards).innerHTML = '<p role="alert">테마를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</p>';
    return;
  }

  cleanExpiredInvitations();
  document.getElementById("close-modal").onclick = () => modal.close();
  const myInvitesButton = document.getElementById("my-invites");
  const header = myInvitesButton.closest("header");
  const headerActions = header.querySelector(".header-actions") || document.createElement("div");
  headerActions.className = "header-actions";
  if (!headerActions.parentElement) myInvitesButton.before(headerActions);
  headerActions.append(myInvitesButton);
  const loginButton = document.createElement("a");
  loginButton.className = "outline account-login";
  loginButton.href = "./account/";
  let signedIn = Boolean(sessionStorage.getItem("onletter-user") || sessionStorage.getItem("onletter-admin"));
  let signingOut = false;
  let revision = 0;
  const authBase = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]').content;
  const updateLoginLabel = () => { loginButton.textContent = signedIn ? "로그아웃" : "로그인"; };
  const clearAccount = () => {
    sessionStorage.removeItem("onletter-user");
    sessionStorage.removeItem("onletter-admin");
    signedIn = false;
    updateLoginLabel();
  };
  async function refreshLoginState() {
    const check = ++revision;
    try {
      const response = await fetch(authBase + "/api/auth/me", { credentials: "include", cache: "no-store" });
      if (check !== revision || signingOut) return;
      if (response.ok) { signedIn = true; updateLoginLabel(); }
      else if (response.status === 401) clearAccount();
    } catch { /* 연결이 끊기면 마지막 로그인 표시를 유지한다. */ }
  }
  updateLoginLabel();
  refreshLoginState();
  window.addEventListener("pageshow", event => { if (event.persisted) refreshLoginState(); });
  loginButton.addEventListener("click", async event => {
    if (!signedIn) return;
    event.preventDefault();
    event.stopPropagation();
    if (signingOut) return;
    signingOut = true;
    revision++;
    try {
      const response = await fetch(authBase + "/api/auth/logout", { method: "POST", credentials: "include" });
      if (!response.ok && response.status !== 401) throw new Error();
      clearAccount();
      location.reload();
    } catch {
      alert("로그아웃하지 못했습니다. 다시 시도해 주세요.");
    } finally { signingOut = false; }
  });
  headerActions.prepend(loginButton);
  myInvitesButton.onclick = myInvites;
  const menuToggle = header.querySelector(".menu-toggle");
  const headerMenu = header.querySelector(".header-menu");
  if (menuToggle && headerMenu) {
    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "메뉴 열기" : "메뉴 닫기");
      headerMenu.classList.toggle("is-open", !isOpen);
    });
    headerMenu.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "메뉴 열기");
        headerMenu.classList.remove("is-open");
      }
    });
  }
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
  if (previewMount) {
    const themeId = new URLSearchParams(location.search).get("theme");
    if (!/^\d+$/.test(themeId) || !themes.has(Number(themeId))) {
      previewMount.innerHTML = '<p role="alert">테마를 찾을 수 없습니다. 테마 목록에서 다시 선택해 주세요.</p>';
      return;
    }
    preview(Number(themeId));
    resumeCheckout(Number(themeId));
    return;
  }

  renderHeroThemes();
  document.querySelectorAll("[data-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.dataset.filter;
        document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === b));
        render();
      }),
  );
  document.getElementById("browse-themes").onclick = () =>
    document.getElementById("themes").scrollIntoView({ behavior: "smooth" });
  document.getElementById("browse-postcards").onclick = () => {
    const postcards = document.getElementById("postcards");
    history.replaceState(null, "", "#postcards");
    postcards.scrollIntoView({ behavior: "smooth" });
  };
  cards.addEventListener("click", (event) => {
    const heart = event.target.closest("[data-favorite-theme]");
    if (heart) {
      favorite(Number(heart.dataset.favoriteTheme));
      return;
    }
    const trigger = event.target.closest("[data-preview-theme]");
    if (trigger) location.assign(`./preview.html?theme=${trigger.dataset.previewTheme}`);
  });
  cards.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches(".thumb")) {
      location.assign(`./preview.html?theme=${event.target.dataset.previewTheme}`);
    }
  });
  document.getElementById("mbody").addEventListener("click", (event) => {
    const button = event.target.closest("[data-saved-id]");
    if (button) openSaved(button.dataset.savedId, button.hasAttribute("data-edit"));
  });

  render();
  initializeStickyTabs();
  guest();
  window.addEventListener("hashchange", () => {
    guest();
  });
}

initializeThemes();
