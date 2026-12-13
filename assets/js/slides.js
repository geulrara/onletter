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
  const url = new URL(document.getElementById("theme-preview") ? "./" : location.pathname, location.href);
  url.hash = d.editSecret ? "invitation=" + d.id : "invite=" + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  return url.href;
}
let refreshMyPageView = null;
function complete(d) {
  if (!d.expiresAt) {
    const expiresAt = invitationExpiry(d.date);
    if (expiresAt) d.expiresAt = expiresAt.toISOString();
  }
  refreshMyPageView?.();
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
    '<article class="guest"><div class="eyebrow">ON LETTER</div><h1>초대장이 만료되었습니다</h1><p>공개 기간이 끝났거나 이 초대장을 찾을 수 없습니다.</p><a class="outline" href="./#themes">온레터 메인으로</a></article>';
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
    <label class="field">전화번호<input type="tel" inputmode="numeric" data-contact-number data-contact-phone="${index}" /><small style="display:block">숫자만 입력하면 하이픈(-)이 자동으로 표시됩니다.</small></label>`;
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
  cleanExpiredInvitations();
  document.getElementById("close-modal").onclick = () => modal.close();
  const myInvitesButton = document.getElementById("my-invites");
  const header = myInvitesButton.closest("header");
  const headerActions = header.querySelector(".header-actions") || document.createElement("div");
  headerActions.className = "header-actions";
  if (!headerActions.parentElement) myInvitesButton.before(headerActions);
  headerActions.append(myInvitesButton);
  const loginButton = document.createElement("button");
  loginButton.type = "button";
  loginButton.className = "outline account-login";
  const signupButton = document.createElement("a");
  signupButton.className = "outline account-signup";
  signupButton.href = "./index.html#signup";
  signupButton.textContent = "회원가입";
  const hasStoredAccount = () =>
    Boolean(sessionStorage.getItem("onletter-user") || sessionStorage.getItem("onletter-admin"));
  let signedIn = hasStoredAccount();
  let signingOut = false;
  let revision = 0;
  const authBase = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]').content;
  const updateLoginLabel = () => {
    loginButton.textContent = signedIn ? "로그아웃" : "로그인";
    signupButton.hidden = signedIn;
    myInvitesButton.hidden = !signedIn;
  };
  let onSignedOut = null;
  const clearAccount = () => {
    sessionStorage.removeItem("onletter-user");
    sessionStorage.removeItem("onletter-admin");
    signedIn = false;
    updateLoginLabel();
    onSignedOut?.();
  };
  async function refreshLoginState() {
    const check = ++revision;
    try {
      const response = await fetch(authBase + "/api/auth/me", { credentials: "include", cache: "no-store" });
      if (check !== revision || signingOut) return;
      if (response.ok) {
        const result = await response.json().catch(() => null);
        if (result?.user?.loginId) {
          sessionStorage.setItem(result.user.role === "admin" ? "onletter-admin" : "onletter-user", result.user.loginId);
        }
        signedIn = true;
        updateLoginLabel();
        window.dispatchEvent(new CustomEvent("onletter-auth-change", { detail: { user: result?.user || null } }));
      } else if (response.status === 401) clearAccount();
    } catch { /* 연결이 끊기면 마지막 로그인 표시를 유지한다. */ }
  }
  updateLoginLabel();
  const initialAuthCheck = refreshLoginState();
  window.addEventListener("onletter-auth-change", () => {
    revision++;
    signedIn = hasStoredAccount();
    updateLoginLabel();
    if (signedIn && activeMainView === "signup") {
      if (location.hash === "#signup") history.replaceState(null, "", location.pathname + location.search);
      restoreHomePage();
    }
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    signedIn = hasStoredAccount();
    updateLoginLabel();
    refreshLoginState();
  });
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
  headerActions.prepend(loginButton, signupButton);
  const main = document.querySelector("main");
  let homeMainFragment = null;
  let activeMainView = null;
  const mypageSection = document.createElement("section");
  mypageSection.className = "section mypage-section";
  mypageSection.setAttribute("aria-labelledby", "mypage-title");
  const signupSection = document.createElement("section");
  signupSection.className = "section signup-section";
  signupSection.setAttribute("aria-labelledby", "signup-title");

  const orderStatusLabel = (statusValue) => ({
    PAYMENT_PENDING: "결제 대기",
    PAYMENT_COMPLETE: "결제 완료",
    SHIPPING: "배송 중",
    DELIVERED: "배송 완료",
  }[statusValue] || statusValue || "결제 완료");

  function renderOrderItems(orders) {
    return orders.length
      ? orders
          .map((item) => {
            const title = item.product || item.orderName || "주문";
            const date = item.paidAt || (item.created_at ? item.created_at.slice(0, 10) : "");
            const address = item.shipping_address || item.address || "";
            const tracking = item.tracking_number || item.tracking || "";
            const shippingInfo = item.carrier ? ` · ${esc(item.carrier)} ${esc(tracking)}` : "";
            return `<div class="mypage-item"><div><strong>${esc(title)}</strong><p class="notice">${esc(date)}${date && address ? " · " : ""}${esc(address)}</p><span class="mypage-status">${esc(orderStatusLabel(item.status))}</span>${shippingInfo ? `<span class="notice">${shippingInfo}</span>` : ""}</div></div>`;
          })
          .join("")
      : '<p class="notice">주문 내역이 없습니다.</p>';
  }

  let memberAddresses = [];

  async function memberApi(path, options = {}) {
    const response = await fetch(`${authBase}${path}`, {
      ...options,
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      clearAccount();
      throw new Error(data.error || "로그인이 필요합니다.");
    }
    if (!response.ok) throw new Error(data.error || "서버 요청에 실패했습니다.");
    return data;
  }

  function renderMemberAddresses() {
    const addressList = mypageSection.querySelector("#mypage-address-list");
    if (!addressList) return;
    addressList.innerHTML = memberAddresses.length
      ? memberAddresses
          .map(
            (item) => `<article class="mypage-address-item${item.isDefault ? " is-default" : ""}">
              <strong>${esc(item.label)}${item.isDefault ? " · 기본" : ""}</strong>
              <p>${esc(item.recipientName)} · ${esc(item.phone)}<br>${esc(item.postalCode ? `(${item.postalCode}) ` : "")}${esc(item.address)}${item.addressDetail ? `<br>${esc(item.addressDetail)}` : ""}</p>
              <div class="mypage-item-actions">
                <button class="outline" type="button" data-edit-address="${esc(item.id)}">수정</button>
                <button class="outline" type="button" data-delete-address="${esc(item.id)}">삭제</button>
              </div>
            </article>`,
          )
          .join("")
      : '<p class="notice">등록된 배송지가 없습니다.</p>';
  }

  function openMemberAddressForm(item = null) {
    const form = mypageSection.querySelector("#mypage-address-form");
    const status = mypageSection.querySelector("#mypage-address-status");
    const title = mypageSection.querySelector("#mypage-address-form-title");
    if (!form) return;
    form.hidden = false;
    form.reset();
    form.elements.id.value = item?.id || "";
    form.elements.label.value = item?.label || "기본 배송지";
    form.elements.recipientName.value = item?.recipientName || "";
    form.elements.phone.value = formatContactPhone(item?.phone || "");
    form.elements.postalCode.value = item?.postalCode || "";
    form.elements.address.value = item?.address || "";
    form.elements.addressDetail.value = item?.addressDetail || "";
    form.elements.isDefault.checked = Boolean(item?.isDefault);
    if (title) title.textContent = item ? "배송지 수정" : "배송지 추가";
    if (status) status.textContent = "";
    form.elements.recipientName.focus();
  }

  async function refreshMemberProfile() {
    const memberId = mypageSection.querySelector("#mypage-member-id");
    try {
      const result = await memberApi("/api/member/profile");
      if (!isMyPageOpen()) return;
      if (memberId && result?.user?.loginId) memberId.value = result.user.loginId;
      memberAddresses = Array.isArray(result?.addresses) ? result.addresses : [];
      renderMemberAddresses();
    } catch (error) {
      const status = mypageSection.querySelector("#mypage-profile-status");
      if (status && isMyPageOpen()) {
        status.hidden = false;
        status.textContent = error.message;
      }
    }
  }

  async function renderMyPageContent() {
    cleanExpiredInvitations();
    const accountName = sessionStorage.getItem("onletter-user") || sessionStorage.getItem("onletter-admin");
    if (!accountName) {
      restoreHomePage();
      return;
    }
    const invitations = JSON.parse(localStorage.getItem(invitationStorageKey) || "[]").filter(
      (item) => !item.owner || item.owner === accountName,
    );
    const localOrders = JSON.parse(localStorage.getItem("onletter-payments") || "[]").filter(
      (item) => !item.owner || item.owner === accountName,
    );
    memberAddresses = [];
    mypageSection.innerHTML = `
      <div class="mypage-head">
        <div>
          <div class="eyebrow">MY PAGE</div>
          <h1 id="mypage-title">${esc(accountName)}님의 마이페이지</h1>
        </div>
        <div class="mypage-actions">
        </div>
      </div>
      <div class="mypage-grid">
        <article class="mypage-card">
          <h2>내 초대장</h2>
          <div class="mypage-list">
            ${
              invitations.length
                ? invitations
                    .map(
                      (d) =>
                        `<div class="mypage-item"><div><strong>${esc(d.names)}</strong><p class="notice">${esc(d.title)} · ${esc(d.date.replace("T", " "))}</p></div><div class="mypage-item-actions"><button class="outline" type="button" data-saved-id="${esc(d.id)}">링크</button><button class="outline" type="button" data-saved-id="${esc(d.id)}" data-edit>수정</button></div></div>`,
                    )
                    .join("")
                : '<p class="notice">아직 만든 초대장이 없어요. 마음에 드는 테마를 골라 시작해보세요.</p>'
            }
          </div>
        </article>
        <article class="mypage-card">
          <h2>주문·배송 현황</h2>
          <div id="mypage-orders" class="mypage-list">${renderOrderItems(localOrders)}</div>
        </article>
        <article class="mypage-card">
          <h2>회원정보</h2>
          <div class="mypage-form">
            <label>아이디<input id="mypage-member-id" type="text" value="${esc(accountName)}" disabled /></label>
            <p id="mypage-profile-status" class="notice" role="status" hidden></p>
          </div>
          <form id="mypage-password-form" class="mypage-form">
            <h3>비밀번호 변경</h3>
            <label>현재 비밀번호<input name="currentPassword" type="password" required autocomplete="current-password" /></label>
            <label>새 비밀번호<input name="newPassword" type="password" maxlength="16" required autocomplete="new-password" /><small class="mypage-help">영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.</small></label>
            <label>새 비밀번호 확인<input name="newPasswordConfirmation" type="password" required autocomplete="new-password" /></label>
            <button class="primary" type="submit">비밀번호 변경</button>
            <p id="mypage-password-status" class="notice" role="status"></p>
          </form>
        </article>
        <article class="mypage-card">
          <div class="mypage-card-head">
            <div>
              <h2>배송지 관리</h2>
              <p class="notice">주문 제작 시 기본 배송지를 자동으로 불러옵니다.</p>
            </div>
            <button class="primary" id="mypage-new-address" type="button">배송지 추가</button>
          </div>
          <div id="mypage-address-list" class="mypage-list"><p class="notice">등록된 배송지가 없습니다.</p></div>
          <form id="mypage-address-form" class="mypage-form mypage-address-form" hidden>
            <h3 id="mypage-address-form-title">배송지 추가</h3>
            <input type="hidden" name="id" />
            <label>배송지 이름<input name="label" value="기본 배송지" maxlength="40" required /></label>
            <label>받는 분<input name="recipientName" maxlength="40" required /></label>
            <label>연락처<input type="tel" inputmode="numeric" data-contact-number name="phone" required /><small style="display:block">숫자만 입력하면 하이픈(-)이 자동으로 표시됩니다.</small></label>
            <label>우편번호<input name="postalCode" inputmode="numeric" maxlength="20" /></label>
            <div class="preview-address-field">
              <label class="field">주소<input name="address" maxlength="180" required /></label>
              <button class="outline" id="mypage-address-search" type="button">주소 검색</button>
            </div>
            <label>상세 주소<input name="addressDetail" maxlength="120" /></label>
            <label class="mypage-check"><input name="isDefault" type="checkbox" /> 기본 배송지로 설정</label>
            <div class="mypage-form-actions">
              <button class="outline" id="mypage-cancel-address" type="button">취소</button>
              <button class="primary" type="submit">저장</button>
            </div>
            <p id="mypage-address-status" class="notice" role="status"></p>
          </form>
        </article>
      </div>`;
    const ordersPromise = fetch(authBase + "/api/orders", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !isMyPageOpen()) return;
        const payload = await response.json().catch(() => null);
        const serverOrders = Array.isArray(payload?.orders) ? payload.orders : [];
        if (!serverOrders.length) return;
        const seen = new Set(serverOrders.map((order) => order.id).filter(Boolean));
        const merged = [...serverOrders, ...localOrders.filter((order) => !seen.has(order.id))];
        const ordersMount = mypageSection.querySelector("#mypage-orders");
        if (ordersMount) ordersMount.innerHTML = renderOrderItems(merged);
      })
      .catch(() => { /* 서버 주문 조회 실패 시 로컬 주문 내역을 유지한다. */ });
    await Promise.all([ordersPromise, refreshMemberProfile()]);
  }

  const isMyPageOpen = () => activeMainView === "mypage";
  let cleanupSignupView = null;

  function showMainView(viewName, section, hash, updateHash = true) {
    if (!main) return;
    if (activeMainView && activeMainView !== viewName) cleanupSignupView?.();
    if (!homeMainFragment) {
      homeMainFragment = document.createDocumentFragment();
      while (main.firstChild) homeMainFragment.append(main.firstChild);
    }
    main.replaceChildren(section);
    activeMainView = viewName;
    if (updateHash && location.hash !== hash) {
      history.pushState({ view: viewName }, "", hash);
    }
    window.scrollTo(0, 0);
  }

  function restoreHomePage(scrollTargetSelector = null) {
    cleanupSignupView?.();
    if (activeMainView && homeMainFragment && main) {
      main.replaceChildren(homeMainFragment);
      activeMainView = null;
      window.ScrollTrigger?.refresh();
    }
    if (scrollTargetSelector) {
      document.querySelector(scrollTargetSelector)?.scrollIntoView({ behavior: "smooth" });
    }
  }

  function openMyPage(updateHash = true) {
    if (previewMount || !main) {
      location.assign("./index.html#mypage");
      return;
    }
    if (!hasStoredAccount()) {
      loginButton.click();
      return;
    }
    showMainView("mypage", mypageSection, "#mypage", updateHash);
    renderMyPageContent();
  }

  const signupIdPattern = /^[A-Za-z0-9_-]{6,15}$/;
  const signupEmailPattern = /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;
  const signupPasswordPattern = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z\d\s])\S{8,16}$/;
  const signupPhonePattern = /^01[016789]\d{8}$/;

  function hasSequentialOrRepeatedChars(password) {
    if (/(.)\1\1/.test(password)) return true;
    for (let i = 0; i <= password.length - 3; i++) {
      const slice = password.slice(i, i + 3);
      if (!/^\d{3}$/.test(slice) && !/^[A-Za-z]{3}$/.test(slice)) continue;
      const lower = slice.toLowerCase();
      const d1 = lower.charCodeAt(1) - lower.charCodeAt(0);
      const d2 = lower.charCodeAt(2) - lower.charCodeAt(1);
      if ((d1 === 1 && d2 === 1) || (d1 === -1 && d2 === -1)) return true;
    }
    return false;
  }

  function containsPersonalInfo(password, email = "", phone = "") {
    const lower = String(password || "").toLowerCase();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const localPart = normalizedEmail.split("@")[0] || "";
    if (normalizedEmail && lower.includes(normalizedEmail)) return true;
    if (localPart.length >= 3 && lower.includes(localPart)) return true;
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length >= 4) {
      if (lower.includes(digits)) return true;
      const middle = digits.length === 11 ? digits.slice(3, 7) : "";
      const last = digits.length >= 8 ? digits.slice(-4) : "";
      if ((middle && lower.includes(middle)) || (last && lower.includes(last))) return true;
    }
    return false;
  }

  function validatePasswordSecurity(password, { email = "", phone = "", checkStrict = true } = {}) {
    if (!password) return { state: "error", message: "비밀번호를 입력해 주세요." };
    if (!signupPasswordPattern.test(password)) {
      return { state: "error", message: "영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요." };
    }
    if (checkStrict) {
      if (hasSequentialOrRepeatedChars(password)) {
        return { state: "error", message: "보안상 연속되거나 동일한 문자는 3자 이상 쓸 수 없어요." };
      }
      if (containsPersonalInfo(password, email, phone)) {
        return { state: "error", message: "이메일이나 휴대폰 번호가 포함된 비밀번호는 사용할 수 없어요." };
      }
    }
    return { state: "success", message: "안전한 비밀번호예요." };
  }

  function renderSignupContent() {
    cleanupSignupView?.();
    let phoneChallenge = "";
    let phoneProof = "";
    let phoneVerifiedNumber = "";
    let phoneTimerId = null;
    let phoneExpiresAt = 0;
    let phoneExpired = false;
    let emailCheckedValue = "";
    let emailAvailable = false;
    let emailTimer = null;
    let emailRevision = 0;
    let idRevision = 0;
    let referralRevision = 0;
    let confirmBlurred = false;
    let passwordBlurred = false;

    signupSection.innerHTML = `
      <div class="mypage-head">
        <div>
          <div class="eyebrow">ONLETTER ACCOUNT</div>
          <h1 id="signup-title">회원가입</h1>
        </div>
      </div>
      <div class="mypage-grid">
        <article class="mypage-card">
          <form id="signup-main-form" class="mypage-form" novalidate>
            <label>아이디
              <input name="id" data-login-id maxlength="15" autocapitalize="none" spellcheck="false" autocomplete="username" placeholder="영문, 숫자, -, _ 조합 6~15자" />
              <small id="signup-id-message" class="mypage-help" role="status">영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.</small>
            </label>
            <label>이메일
              <input name="email" type="email" maxlength="254" autocapitalize="none" spellcheck="false" autocomplete="email" placeholder="name@email.com" />
              <small id="signup-email-message" class="mypage-help" role="status"></small>
            </label>
            <label>비밀번호
              <input name="password" type="password" maxlength="16" autocomplete="new-password" placeholder="영문, 숫자, 특수문자 조합 8~16자" />
              <small id="signup-password-message" class="mypage-help" role="status">영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.</small>
            </label>
            <label>비밀번호 확인
              <input name="passwordConfirmation" type="password" maxlength="16" autocomplete="new-password" placeholder="비밀번호를 한 번 더 입력해 주세요" />
              <small id="signup-password-confirm-message" class="mypage-help" role="status"></small>
            </label>
            <fieldset class="signup-email-fieldset">
              <legend>휴대폰 번호</legend>
              <div class="signup-field-row">
                <input name="phone" type="tel" inputmode="numeric" data-contact-number maxlength="13" autocomplete="tel-national" placeholder="010-1234-5678" />
                <button id="signup-phone-send" type="button" class="outline">인증번호 받기</button>
              </div>
              <div class="signup-field-row" id="signup-phone-code-row" hidden>
                <input id="signup-phone-code" aria-label="휴대폰 인증번호" placeholder="인증번호 6자리" inputmode="numeric" maxlength="6" autocomplete="one-time-code" />
                <span id="signup-phone-timer" class="signup-timer" aria-live="off">03:00</span>
                <button id="signup-phone-confirm" class="outline" type="button">인증 확인</button>
              </div>
              <small id="signup-phone-message" class="mypage-help" role="status"></small>
            </fieldset>
            <label>추천인 코드 (선택)
              <input name="referralCode" maxlength="32" autocapitalize="characters" spellcheck="false" placeholder="추천인 코드가 있다면 입력해 주세요" />
              <small id="signup-referral-message" class="mypage-help" role="status"></small>
            </label>
            <button class="primary" type="submit">회원가입</button>
            <p id="signup-status" class="mypage-help" role="status"></p>
          </form>
        </article>
      </div>`;

    const form = signupSection.querySelector("#signup-main-form");
    const idInput = form.elements.id;
    const emailInput = form.elements.email;
    const passwordInput = form.elements.password;
    const passwordConfirmInput = form.elements.passwordConfirmation;
    const phoneInput = form.elements.phone;
    const referralInput = form.elements.referralCode;
    const idMessage = signupSection.querySelector("#signup-id-message");
    const emailMessage = signupSection.querySelector("#signup-email-message");
    const passwordMessage = signupSection.querySelector("#signup-password-message");
    const passwordConfirmMessage = signupSection.querySelector("#signup-password-confirm-message");
    const phoneSendButton = signupSection.querySelector("#signup-phone-send");
    const phoneCodeRow = signupSection.querySelector("#signup-phone-code-row");
    const phoneCodeInput = signupSection.querySelector("#signup-phone-code");
    const phoneTimerLabel = signupSection.querySelector("#signup-phone-timer");
    const phoneConfirmButton = signupSection.querySelector("#signup-phone-confirm");
    const phoneMessage = signupSection.querySelector("#signup-phone-message");
    const referralMessage = signupSection.querySelector("#signup-referral-message");
    const status = signupSection.querySelector("#signup-status");
    const submitButton = form.querySelector('[type="submit"]');

    const setFieldState = (input, messageEl, state, text) => {
      if (input) {
        input.classList.toggle("is-error", state === "error");
        input.classList.toggle("is-success", state === "success");
      }
      if (messageEl) {
        messageEl.classList.toggle("is-error", state === "error");
        messageEl.classList.toggle("is-success", state === "success");
        messageEl.textContent = text;
      }
    };

    const stopPhoneTimer = () => {
      if (phoneTimerId !== null) {
        window.clearInterval(phoneTimerId);
        phoneTimerId = null;
      }
    };
    cleanupSignupView = () => {
      stopPhoneTimer();
      window.clearTimeout(emailTimer);
    };

    const formatTimer = (ms) => {
      const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
      const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
      const seconds = String(totalSeconds % 60).padStart(2, "0");
      return `${minutes}:${seconds}`;
    };

    const startPhoneTimer = (seconds) => {
      stopPhoneTimer();
      phoneExpired = false;
      phoneExpiresAt = Date.now() + seconds * 1000;
      phoneTimerLabel.textContent = formatTimer(phoneExpiresAt - Date.now());
      phoneTimerId = window.setInterval(() => {
        const remaining = phoneExpiresAt - Date.now();
        phoneTimerLabel.textContent = formatTimer(remaining);
        if (remaining <= 0) {
          stopPhoneTimer();
          phoneExpired = true;
          phoneProof = "";
          setFieldState(phoneCodeInput, phoneMessage, "error", "인증 유효시간이 지났어요. 인증번호를 다시 받아 주세요.");
        }
      }, 250);
    };

    const checkLoginId = async (isSubmit = false) => {
      const value = idInput.value.trim();
      if (!value) {
        if (isSubmit) setFieldState(idInput, idMessage, "error", "아이디를 입력해 주세요.");
        else setFieldState(idInput, idMessage, "neutral", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
        return false;
      }
      if (!signupIdPattern.test(value)) {
        setFieldState(idInput, idMessage, "error", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
        return false;
      }
      const version = ++idRevision;
      try {
        const response = await fetch(`${authBase}/api/auth/id/check?loginId=${encodeURIComponent(value)}`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (version !== idRevision) return false;
        if (!response.ok || !result.available) {
          setFieldState(idInput, idMessage, "error", result.error || "이미 사용 중인 아이디예요.");
          return false;
        }
        setFieldState(idInput, idMessage, "success", result.message || "사용 가능한 아이디예요.");
        return true;
      } catch {
        setFieldState(idInput, idMessage, "neutral", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
        return true;
      }
    };

    const checkEmail = async ({ isSubmit = false, fromChange = false } = {}) => {
      const value = emailInput.value.trim();
      if (!value) {
        emailCheckedValue = "";
        emailAvailable = false;
        if (isSubmit) setFieldState(emailInput, emailMessage, "error", "이메일 주소를 입력해 주세요.");
        else setFieldState(emailInput, emailMessage, "neutral", "");
        return false;
      }
      if (!signupEmailPattern.test(value)) {
        emailCheckedValue = "";
        emailAvailable = false;
        if (!fromChange || isSubmit) {
          setFieldState(emailInput, emailMessage, "error", "올바른 이메일 형식이 아니에요. (예: name@email.com)");
        }
        return false;
      }
      const version = ++emailRevision;
      try {
        const response = await fetch(`${authBase}/api/auth/email/check?email=${encodeURIComponent(value)}`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (version !== emailRevision) return false;
        emailCheckedValue = value;
        if (!response.ok || !result.available) {
          emailAvailable = false;
          setFieldState(emailInput, emailMessage, "error", result.error || "이미 가입된 이메일이에요. 로그인을 진행해 주세요.");
          return false;
        }
        emailAvailable = true;
        setFieldState(emailInput, emailMessage, "success", "사용 가능한 이메일이에요.");
        return true;
      } catch {
        emailAvailable = false;
        setFieldState(emailInput, emailMessage, "error", "이메일 확인 서버에 연결하지 못했어요.");
        return false;
      }
    };

    const evaluatePassword = ({ isSubmit = false, isBlur = false } = {}) => {
      const value = passwordInput.value;
      const email = emailInput.value.trim();
      const phone = phoneInput.value.replace(/\D/g, "");
      if (!value) {
        if (isSubmit) setFieldState(passwordInput, passwordMessage, "error", "비밀번호를 입력해 주세요.");
        else setFieldState(passwordInput, passwordMessage, "neutral", "영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.");
        return false;
      }
      if (!signupPasswordPattern.test(value)) {
        setFieldState(passwordInput, passwordMessage, "error", "영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.");
        return false;
      }
      const strictResult = validatePasswordSecurity(value, { email, phone, checkStrict: true });
      if (strictResult.state === "error") {
        if (isBlur || isSubmit || passwordBlurred) {
          setFieldState(passwordInput, passwordMessage, "error", strictResult.message);
        } else {
          setFieldState(passwordInput, passwordMessage, "neutral", "영문, 숫자, 특수문자를 조합해 8~16자로 입력해 주세요.");
        }
        return false;
      }
      setFieldState(passwordInput, passwordMessage, "success", "안전한 비밀번호예요.");
      return true;
    };

    const evaluatePasswordConfirm = ({ isSubmit = false, isBlur = false } = {}) => {
      const value = passwordConfirmInput.value;
      const password = passwordInput.value;
      if (!value) {
        if (isSubmit) setFieldState(passwordConfirmInput, passwordConfirmMessage, "error", "비밀번호를 한 번 더 입력해 주세요.");
        else if (confirmBlurred) setFieldState(passwordConfirmInput, passwordConfirmMessage, "error", "비밀번호를 한 번 더 입력해 주세요.");
        else setFieldState(passwordConfirmInput, passwordConfirmMessage, "neutral", "");
        return false;
      }
      if (value !== password) {
        if (isBlur || isSubmit || confirmBlurred) {
          setFieldState(passwordConfirmInput, passwordConfirmMessage, "error", "입력하신 비밀번호와 일치하지 않아요.");
        } else {
          setFieldState(passwordConfirmInput, passwordConfirmMessage, "neutral", "");
        }
        return false;
      }
      setFieldState(passwordConfirmInput, passwordConfirmMessage, "success", "비밀번호가 일치해요.");
      return true;
    };

    const validatePhoneFormat = (isSubmit = false) => {
      const digits = phoneInput.value.replace(/\D/g, "");
      if (!digits) {
        if (isSubmit) setFieldState(phoneInput, phoneMessage, "error", "본인 명의의 휴대폰 번호를 입력해 주세요.");
        else setFieldState(phoneInput, phoneMessage, "neutral", "");
        return false;
      }
      if (!signupPhonePattern.test(digits)) {
        setFieldState(phoneInput, phoneMessage, "error", "올바른 휴대폰 번호 11자리를 입력해 주세요.");
        return false;
      }
      return true;
    };

    const checkReferral = async () => {
      const code = referralInput.value.trim();
      if (!code) {
        setFieldState(referralInput, referralMessage, "neutral", "");
        return true;
      }
      const version = ++referralRevision;
      try {
        const response = await fetch(`${authBase}/api/auth/referral/check?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (version !== referralRevision) return false;
        if (!response.ok || !result.valid) {
          setFieldState(referralInput, referralMessage, "error", result.error || "유효하지 않은 추천인 코드예요. 코드를 다시 확인해 주세요.");
          return false;
        }
        setFieldState(referralInput, referralMessage, "success", result.message || "추천인 코드가 적용되었어요. (가입 완료 시 혜택 지급)");
        return true;
      } catch {
        setFieldState(referralInput, referralMessage, "error", "추천인 코드를 확인하지 못했어요.");
        return false;
      }
    };

    idInput.addEventListener("login-id-blocked", (event) => {
      setFieldState(
        idInput,
        idMessage,
        "error",
        event.detail?.hangul
          ? "아이디에는 한글을 입력할 수 없어요. 영문, 숫자, 하이픈(-), 밑줄(_)만 사용해 주세요."
          : "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 입력할 수 있어요.",
      );
    });
    idInput.onblur = () => {
      if (idInput.dataset.loginIdResetting === "true") return;
      if (idInput.dataset.loginIdBlocked === "true" && !idInput.value.trim()) return;
      checkLoginId(false);
    };
    idInput.oninput = (event) => {
      if (idInput.dataset.loginIdResetting === "true") return;
      if (idInput.dataset.loginIdBlocked === "true") {
        const isValidChange =
          event.inputType?.startsWith("deleteContent") ||
          (typeof event.data === "string" && event.data.length > 0 && /^[A-Za-z0-9_-]+$/.test(event.data));
        if (!isValidChange) return;
        delete idInput.dataset.loginIdBlocked;
      }
      if (!idInput.value.trim()) setFieldState(idInput, idMessage, "neutral", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
      else if (!signupIdPattern.test(idInput.value.trim())) {
        setFieldState(idInput, idMessage, "error", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
      } else {
        setFieldState(idInput, idMessage, "neutral", "영문 대소문자, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
      }
    };

    emailInput.onblur = () => {
      window.clearTimeout(emailTimer);
      checkEmail({ isSubmit: false });
      if (passwordInput.value) evaluatePassword({ isBlur: passwordBlurred });
    };
    emailInput.oninput = () => {
      const hadCheck = Boolean(emailCheckedValue || emailMessage.textContent);
      emailCheckedValue = "";
      emailAvailable = false;
      if (!hadCheck) return;
      window.clearTimeout(emailTimer);
      emailTimer = window.setTimeout(() => checkEmail({ fromChange: true }), 250);
    };

    passwordInput.oninput = () => {
      evaluatePassword({ isBlur: false });
      if (passwordConfirmInput.value || confirmBlurred) evaluatePasswordConfirm({ isBlur: false });
    };
    passwordInput.onblur = () => {
      passwordBlurred = true;
      if (passwordInput.value) evaluatePassword({ isBlur: true });
    };

    passwordConfirmInput.oninput = () => evaluatePasswordConfirm({ isBlur: false });
    passwordConfirmInput.onblur = () => {
      confirmBlurred = true;
      if (passwordConfirmInput.value) evaluatePasswordConfirm({ isBlur: true });
    };

    phoneInput.oninput = () => {
      const digits = phoneInput.value.replace(/\D/g, "");
      if (phoneProof && digits !== phoneVerifiedNumber) {
        phoneProof = "";
        phoneVerifiedNumber = "";
        phoneChallenge = "";
        stopPhoneTimer();
        phoneCodeRow.hidden = true;
        setFieldState(phoneInput, phoneMessage, "neutral", "");
      } else if (!phoneProof && phoneChallenge && digits !== phoneVerifiedNumber) {
        stopPhoneTimer();
        phoneChallenge = "";
        phoneCodeRow.hidden = true;
      } else if (!phoneProof && signupPhonePattern.test(digits) && phoneMessage.classList.contains("is-error")) {
        setFieldState(phoneInput, phoneMessage, "neutral", "");
      }
      if (passwordInput.value && passwordBlurred) evaluatePassword({ isBlur: true });
    };
    phoneInput.onblur = () => {
      if (!phoneProof && phoneInput.value.replace(/\D/g, "")) validatePhoneFormat(false);
      if (passwordInput.value && passwordBlurred) evaluatePassword({ isBlur: true });
    };

    referralInput.onblur = () => checkReferral();
    referralInput.oninput = () => {
      if (!referralInput.value.trim()) setFieldState(referralInput, referralMessage, "neutral", "");
    };

    phoneSendButton.onclick = async () => {
      const digits = phoneInput.value.replace(/\D/g, "");
      if (!digits) {
        setFieldState(phoneInput, phoneMessage, "error", "본인 명의의 휴대폰 번호를 입력해 주세요.");
        phoneInput.focus();
        return;
      }
      if (!signupPhonePattern.test(digits)) {
        setFieldState(phoneInput, phoneMessage, "error", "올바른 휴대폰 번호 11자리를 입력해 주세요.");
        phoneInput.focus();
        return;
      }
      phoneSendButton.disabled = true;
      try {
        const response = await fetch(authBase + "/api/auth/phone/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: digits }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          setFieldState(phoneInput, phoneMessage, "error", result.error || "인증번호 요청에 실패했어요.");
          return;
        }
        phoneChallenge = result.challenge;
        phoneProof = "";
        phoneVerifiedNumber = digits;
        phoneCodeInput.value = "";
        phoneCodeRow.hidden = false;
        phoneSendButton.textContent = "재전송";
        startPhoneTimer(Number(result.expiresInSeconds || 180));
        const hint = result.simulationCode ? ` (테스트 인증번호: ${result.simulationCode})` : "";
        setFieldState(phoneInput, phoneMessage, "neutral", `인증번호 6자리를 입력해 주세요.${hint}`);
        phoneCodeInput.focus();
      } catch {
        setFieldState(phoneInput, phoneMessage, "error", "인증 서버에 연결하지 못했어요.");
      } finally {
        phoneSendButton.disabled = false;
      }
    };

    phoneConfirmButton.onclick = async () => {
      const digits = phoneInput.value.replace(/\D/g, "");
      if (phoneExpired || !phoneChallenge) {
        setFieldState(phoneCodeInput, phoneMessage, "error", "인증 유효시간이 지났어요. 인증번호를 다시 받아 주세요.");
        return;
      }
      const code = phoneCodeInput.value.trim();
      if (!/^\d{6}$/.test(code)) {
        setFieldState(phoneCodeInput, phoneMessage, "error", "인증번호가 일치하지 않아요. 문자를 다시 확인해 주세요.");
        phoneCodeInput.focus();
        return;
      }
      phoneConfirmButton.disabled = true;
      try {
        const response = await fetch(authBase + "/api/auth/phone/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: digits, challenge: phoneChallenge, code }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          setFieldState(phoneCodeInput, phoneMessage, "error", result.error || "인증번호가 일치하지 않아요. 문자를 다시 확인해 주세요.");
          return;
        }
        stopPhoneTimer();
        phoneProof = result.proof;
        phoneVerifiedNumber = digits;
        phoneCodeRow.hidden = true;
        setFieldState(phoneInput, phoneMessage, "success", "휴대폰 인증이 완료되었어요.");
        setFieldState(phoneCodeInput, null, "neutral", "");
      } catch {
        setFieldState(phoneCodeInput, phoneMessage, "error", "인증 확인에 실패했어요. 다시 시도해 주세요.");
      } finally {
        phoneConfirmButton.disabled = false;
      }
    };

    form.onsubmit = async (event) => {
      event.preventDefault();
      setFieldState(null, status, "neutral", "");
      const [idOk, emailOk, referralOk] = await Promise.all([
        checkLoginId(true),
        checkEmail({ isSubmit: true }),
        checkReferral(),
      ]);
      const passwordOk = evaluatePassword({ isSubmit: true, isBlur: true });
      const confirmOk = evaluatePasswordConfirm({ isSubmit: true, isBlur: true });
      const phoneFormatOk = validatePhoneFormat(true);
      const digits = phoneInput.value.replace(/\D/g, "");
      const phoneOk = phoneFormatOk && Boolean(phoneProof) && phoneVerifiedNumber === digits;
      if (phoneFormatOk && !phoneOk) {
        setFieldState(
          phoneCodeInput,
          phoneMessage,
          "error",
          phoneExpired ? "인증 유효시간이 지났어요. 인증번호를 다시 받아 주세요." : "휴대폰 인증을 완료해 주세요.",
        );
      }
      if (!idOk) { idInput.focus(); return; }
      if (!emailOk) { emailInput.focus(); return; }
      if (!passwordOk) { passwordInput.focus(); return; }
      if (!confirmOk) { passwordConfirmInput.focus(); return; }
      if (!phoneOk) { (phoneFormatOk && !phoneCodeRow.hidden ? phoneCodeInput : phoneInput).focus(); return; }
      if (!referralOk) { referralInput.focus(); return; }

      setFieldState(null, status, "neutral", "처리 중입니다.");
      submitButton.disabled = true;
      try {
        const result = await memberApi("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            loginId: idInput.value.trim(),
            email: emailInput.value.trim(),
            phone: digits,
            phoneProof,
            password: passwordInput.value,
            passwordConfirmation: passwordConfirmInput.value,
            referralCode: referralInput.value.trim(),
          }),
        });
        cleanupSignupView?.();
        sessionStorage.removeItem("onletter-admin");
        sessionStorage.setItem("onletter-user", result.user.loginId);
        signedIn = true;
        updateLoginLabel();
        window.dispatchEvent(new CustomEvent("onletter-auth-change", { detail: { user: result.user } }));
        if (location.hash === "#signup") history.replaceState(null, "", location.pathname + location.search);
        restoreHomePage();
        toast("회원가입이 완료되었습니다.");
      } catch (error) {
        setFieldState(null, status, "error", error.message);
      } finally {
        submitButton.disabled = false;
      }
    };
  }

  function openSignupPage(updateHash = true) {
    if (previewMount || !main) {
      location.assign("./index.html#signup");
      return;
    }
    if (hasStoredAccount()) {
      openMyPage(updateHash);
      return;
    }
    showMainView("signup", signupSection, "#signup", updateHash);
    renderSignupContent();
  }

  refreshMyPageView = () => {
    if (isMyPageOpen()) renderMyPageContent();
  };
  onSignedOut = () => {
    if (!isMyPageOpen()) return;
    if (location.hash === "#mypage") history.replaceState(null, "", location.pathname + location.search);
    restoreHomePage();
  };
  mypageSection.addEventListener("click", async (event) => {
    const savedButton = event.target.closest("[data-saved-id]");
    if (savedButton) {
      openSaved(savedButton.dataset.savedId, savedButton.hasAttribute("data-edit"));
      return;
    }
    if (event.target.closest("#mypage-new-address")) {
      openMemberAddressForm();
      return;
    }
    if (event.target.closest("#mypage-cancel-address")) {
      const form = mypageSection.querySelector("#mypage-address-form");
      if (form) form.hidden = true;
      return;
    }
    if (event.target.closest("#mypage-address-search")) {
      const form = mypageSection.querySelector("#mypage-address-form");
      if (!form) return;
      openRoadAddressSearch(form.elements.address.value, (result) => {
        const address = result.roadAddress || result.jibunAddress || result.address;
        if (!address) return;
        form.elements.address.value = address;
        const postalCode = result.addressElements?.find((el) => el.types?.includes("POSTAL_CODE"))?.longName;
        if (postalCode && form.elements.postalCode) form.elements.postalCode.value = postalCode;
        modal.close();
        form.elements.addressDetail?.focus();
      });
      return;
    }
    const editAddress = event.target.closest("[data-edit-address]");
    if (editAddress) {
      openMemberAddressForm(memberAddresses.find((item) => item.id === editAddress.dataset.editAddress));
      return;
    }
    const deleteAddress = event.target.closest("[data-delete-address]");
    if (deleteAddress && confirm("이 배송지를 삭제할까요?")) {
      const status = mypageSection.querySelector("#mypage-address-status");
      try {
        await memberApi(`/api/member/addresses/${deleteAddress.dataset.deleteAddress}`, { method: "DELETE" });
        await refreshMemberProfile();
      } catch (error) {
        if (status) status.textContent = error.message;
      }
    }
  });
  mypageSection.addEventListener("submit", async (event) => {
    const form = event.target;
    if (form.id === "mypage-password-form") {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const status = mypageSection.querySelector("#mypage-password-status");
      const passwordCheck = validatePasswordSecurity(data.newPassword || "", { checkStrict: true });
      if (passwordCheck.state === "error") {
        if (status) {
          status.className = "mypage-help is-error";
          status.textContent = passwordCheck.message;
        }
        return;
      }
      if (data.newPassword !== data.newPasswordConfirmation) {
        if (status) {
          status.className = "mypage-help is-error";
          status.textContent = "입력하신 비밀번호와 일치하지 않아요.";
        }
        return;
      }
      if (status) {
        status.className = "notice";
        status.textContent = "변경 중입니다.";
      }
      try {
        await memberApi("/api/member/password", { method: "PATCH", body: JSON.stringify(data) });
        form.reset();
        if (status) {
          status.className = "mypage-help is-success";
          status.textContent = "비밀번호를 변경했습니다.";
        }
      } catch (error) {
        if (status) {
          status.className = "mypage-help is-error";
          status.textContent = error.message;
        }
      }
      return;
    }
    if (form.id === "mypage-address-form") {
      event.preventDefault();
      const status = mypageSection.querySelector("#mypage-address-status");
      if (status) status.textContent = "저장 중입니다.";
      const data = Object.fromEntries(new FormData(form));
      data.isDefault = form.elements.isDefault.checked;
      try {
        await memberApi(data.id ? `/api/member/addresses/${data.id}` : "/api/member/addresses", {
          method: data.id ? "PATCH" : "POST",
          body: JSON.stringify(data),
        });
        form.hidden = true;
        await refreshMemberProfile();
      } catch (error) {
        if (status) status.textContent = error.message;
      }
    }
  });
  header.addEventListener("click", (event) => {
    if (!activeMainView) return;
    const link = event.target.closest("a.logo, nav a");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (href === "#") {
      event.preventDefault();
      if (["#mypage", "#signup"].includes(location.hash)) {
        history.replaceState(null, "", location.pathname + location.search);
      }
      restoreHomePage();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (href.startsWith("#")) {
      restoreHomePage(href);
    }
  });
  myInvitesButton.onclick = () => openMyPage();
  signupButton.addEventListener("click", (event) => {
    if (previewMount || !main) return;
    event.preventDefault();
    openSignupPage();
  });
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
  const openThemePreview = (id) => location.assign(`./preview.html?theme=${id}`);
  cards.addEventListener("click", (event) => {
    const heart = event.target.closest("[data-favorite-theme]");
    if (heart) {
      favorite(Number(heart.dataset.favoriteTheme));
      return;
    }
    const trigger = event.target.closest("[data-preview-theme]");
    if (trigger) openThemePreview(trigger.dataset.previewTheme);
  });
  cards.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches(".thumb")) {
      openThemePreview(event.target.dataset.previewTheme);
    }
  });
  render();
  initializeStickyTabs();
  guest();
  const syncMainViewHash = () => {
    if (location.hash === "#mypage") {
      if (hasStoredAccount()) openMyPage(false);
      else {
        history.replaceState(null, "", location.pathname + location.search);
        loginButton.click();
      }
    } else if (location.hash === "#signup") {
      if (hasStoredAccount()) {
        history.replaceState(null, "", location.pathname + location.search);
        restoreHomePage();
      } else {
        openSignupPage(false);
      }
    } else if (activeMainView) {
      const target = /^#[A-Za-z0-9_-]+$/.test(location.hash) ? location.hash : null;
      restoreHomePage(target);
    }
  };
  if (location.hash === "#mypage") {
    if (hasStoredAccount()) openMyPage(false);
    else initialAuthCheck.then(syncMainViewHash);
  } else if (location.hash === "#signup") {
    if (hasStoredAccount()) initialAuthCheck.then(syncMainViewHash);
    else openSignupPage(false);
  }
  window.addEventListener("hashchange", () => {
    guest();
    syncMainViewHash();
  });
}

initializeThemes();
