import { loadSdk } from "./payment-sdk.js";
import { loadCatalog } from "./catalog.js";
import { calligraphyThemes, designs, makeLineArt, renderBack, renderCalligraphy, renderFront, renderGallery } from "./postcard-art.js?v=calligraphy-phrases-2026";

const form = document.getElementById("postcard-form");
const shippingFields = document.createElement("div");
shippingFields.className = "postcard-shipping-fields";
shippingFields.innerHTML = `<h3>배송 정보</h3><button type="button" class="outline" data-load-member-address>등록 배송지 불러오기</button><label class="field">받는 분 이름<input name="shippingName" required maxlength="30" /></label><label class="field">연락처<input type="tel" inputmode="numeric" data-contact-number name="shippingPhone" required /><small style="display:block">숫자만 입력하면 하이픈(-)이 자동으로 표시됩니다.</small></label><div class="preview-address-field"><label class="field">배송지<input name="shippingAddress" required maxlength="180" placeholder="도로명 주소와 상세 주소를 입력해 주세요" /></label><button class="outline" id="postcard-shipping-address-search" type="button">주소 검색</button></div><p class="notice" data-shipping-address-status>회원 배송지가 없으면 아래에 새 배송지를 입력해 주세요.</p>`;
const orderPrice = document.getElementById("postcard-order-price");
(document.getElementById("postcard-size-help") || orderPrice).before(shippingFields);
const gallery = document.getElementById("postcard-gallery");
const front = document.getElementById("postcard-front");
const back = document.getElementById("postcard-back");
const status = document.getElementById("postcard-status");
const downloads = document.getElementById("postcard-downloads");
const pay = document.getElementById("postcard-order");
const photoAdd = document.getElementById("postcard-photo-add");
const photoField = document.getElementById("postcard-photo-field");
const photoHelp = document.getElementById("postcard-photo-help");
const slots = document.getElementById("postcard-photo-slots");
const calligraphy = document.getElementById("postcard-calligraphy");
const frames = document.getElementById("postcard-frames");
const orientation = document.getElementById("postcard-orientation");
const formats = new Map([
  [0, { label: "라인 아트", title: "라인아트 엽서 제작", caption: "앞면 · 라인아트" }],
  [2, { label: "캘리그라피", title: "캘리그라피 엽서 제작", caption: "앞면 · 캘리그라피" }],
  [3, { label: "갤러리", title: "갤러리 엽서 제작", caption: "앞면 · 사진 갤러리" }],
]);
const printPrices = new Map([
  [0, new Map([[100, 49000], [200, 59000], [300, 69000], [400, 79000], [500, 89000]])],
  [2, new Map([[100, 39000], [200, 49000], [300, 59000], [400, 69000], [500, 79000]])],
  [3, new Map([[100, 29000], [200, 39000], [300, 49000], [400, 59000], [500, 69000]])],
]);
const storageKey = "onletter-postcard-order";
const requiredFields = ["groom", "bride", "date", "venue", "frontGreeting", "backGreeting", "shippingName", "shippingPhone", "shippingAddress"];
const fields = [...requiredFields, "address"];
const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });
let design = 0;
let selectedPostcard;
let legacyDesign = null;
let calligraphyIndex = 0;
let calligraphyInputDefaults = { front: "", back: "" };
let frameCount = 2;
const orientations = { 0: "landscape", 2: "landscape", 3: "landscape" };
let galleryPhotos = [null, null, null];
let photo;
let lineArt;
let illustrationUrl;
const svgDownload = document.createElement("a");
svgDownload.download = "onletter-illustration.svg";
svgDownload.textContent = "일러스트 SVG 다운로드";
svgDownload.hidden = true;
photoHelp.after(svgDownload);
const exampleArt = new Image();
let uploadVersion = 0;
const maxIllustrationChanges = 3;
let illustrationQuota = { limit: maxIllustrationChanges, used: 0, remaining: maxIllustrationChanges, loaded: false };

const postcardApiBase = () =>
  /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]')?.content.trim() || "";
const signedInAccount = () => sessionStorage.getItem("onletter-user") || sessionStorage.getItem("onletter-admin") || "";

function updatePhotoHelp() {
  if (design === 3) {
    photoHelp.textContent = "JPG·PNG·WebP, 장당 15MB 이하. 프레임마다 사진 한 장을 넣어 주세요.";
    return;
  }
  if (!signedInAccount()) {
    photoHelp.textContent = `JPG·PNG·WebP, 15MB 이하. 로그인 후 1장을 선택해 라인아트 이미지를 생성할 수 있습니다. (계정당 최대 ${maxIllustrationChanges}회 변경 가능)`;
    return;
  }
  if (illustrationQuota.loaded && illustrationQuota.remaining <= 0) {
    photoHelp.textContent = `계정당 사진 변경 횟수(${illustrationQuota.limit}회)를 모두 사용했습니다. 엽서 제작 결제 후 다시 ${illustrationQuota.limit}회 변경할 수 있습니다.`;
    return;
  }
  photoHelp.textContent = `JPG·PNG·WebP, 15MB 이하. 앞면 · 아트라인으로 제작됩니다. (남은 사진 변경 횟수: ${illustrationQuota.remaining} / ${illustrationQuota.limit}회)`;
}

let quotaRequest = null;

async function refreshIllustrationQuota() {
  const api = postcardApiBase();
  if (!api || !signedInAccount()) {
    illustrationQuota = { limit: maxIllustrationChanges, used: 0, remaining: maxIllustrationChanges, loaded: false };
    updateOptions();
    return;
  }
  if (!quotaRequest) {
    quotaRequest = fetch(api + "/api/postcard/illustration/quota", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          illustrationQuota = { limit: maxIllustrationChanges, used: 0, remaining: maxIllustrationChanges, loaded: false };
        } else if (response.ok) {
          const result = await response.json();
          illustrationQuota = {
            limit: Number(result.limit ?? maxIllustrationChanges),
            used: Number(result.used ?? 0),
            remaining: Math.max(0, Number(result.remaining ?? maxIllustrationChanges)),
            loaded: true,
          };
        }
      })
      .catch(() => { /* 서버 연결 실패 시 마지막 상태 유지 */ })
      .finally(() => {
        quotaRequest = null;
      });
  }
  await quotaRequest;
  updateOptions();
}

let session;

const dialog = document.createElement("dialog");
dialog.className = "postcard-payment";
dialog.setAttribute("aria-labelledby", "postcard-payment-title");
dialog.innerHTML = `
  <div class="postcard-payment-head">
    <h2 id="postcard-payment-title">초대장 제작 결제</h2>
    <button type="button" class="outline" data-close>닫기</button>
  </div>
  <p role="status" data-payment-status></p>
  <div id="postcard-payment-methods"></div>
  <div id="postcard-payment-agreement"></div>
  <button class="primary wide" type="button" data-pay disabled>결제하기</button>`;
document.body.append(dialog);
const checkoutStatus = dialog.querySelector("[data-payment-status]");
const checkoutButton = dialog.querySelector("[data-pay]");
dialog.querySelector("[data-close]").onclick = () => dialog.close();

function draftFields() {
  return Object.fromEntries(fields.map((name) => [name, form.elements.namedItem(name).value.trim()]));
}

async function loadMemberAddress() {
  const status = shippingFields.querySelector("[data-shipping-address-status]");
  if (!sessionStorage.getItem("onletter-user")) {
    status.textContent = "로그인하면 마이페이지에 등록한 배송지를 불러올 수 있습니다.";
    return;
  }
  const api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://127.0.0.1:8787" : document.querySelector('meta[name="payment-api-url"]')?.content.trim();
  if (!api) return;
  status.textContent = "배송지를 불러오는 중입니다.";
  try {
    const response = await fetch(`${api}/api/member/addresses`, { credentials: "include" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "배송지를 불러오지 못했습니다.");
    const address = (result.addresses || []).find((item) => item.isDefault) || result.addresses?.[0];
    if (!address) {
      status.textContent = "등록된 배송지가 없습니다. 아래에 새 배송지를 입력하거나 마이페이지에서 등록해 주세요.";
      return;
    }
    form.elements.shippingName.value = address.recipientName || "";
    form.elements.shippingPhone.value = formatContactPhone(address.phone || "");
    form.elements.shippingAddress.value = [address.address, address.addressDetail].filter(Boolean).join(" ");
    status.textContent = `${address.label}을(를) 불러왔습니다. 필요하면 주문 전에 수정할 수 있습니다.`;
  } catch (error) {
    status.textContent = error.message;
  }
}

shippingFields.querySelector("[data-load-member-address]").onclick = loadMemberAddress;
loadMemberAddress();

function selectedStyle() {
  const style = designs[legacyDesign ?? design];
  return { ...style, paper: selectedPostcard?.background || "#ffffff", ink: selectedPostcard?.ink || style.ink };
}

const loadedFontRequests = new Set();

function ensureCalligraphyFontLoaded(theme, text) {
  if (!theme?.font || !text || !document.fonts?.load) return;
  const spec = `${theme.phraseSize || 108}px ${theme.font}`;
  const key = `${spec}:${text}`;
  if (loadedFontRequests.has(key)) return;
  loadedFontRequests.add(key);
  document.fonts
    .load(spec, text)
    .then((faces) => {
      if (faces.length && design === 2 && calligraphyThemes[calligraphyIndex] === theme) {
        render();
      }
    })
    .catch(() => {
      loadedFontRequests.delete(key);
    });
}

function render() {
  const draft = draftFields();
  const names = [draft.groom || "한아름", draft.bride || "정다운"].join(" · ");
  const frontGreeting = draft.frontGreeting || "우리의 시작을 축복해요.";
  const backGreeting = draft.backGreeting || "우리의 시작을 축복해요.";
  const date = draft.date && new Date(draft.date);
  const style = selectedStyle();
  const calligraphyTheme = design === 2 ? calligraphyThemes[calligraphyIndex] : null;
  const frontArt = lineArt || (design === 0 && legacyDesign === null && exampleArt.naturalWidth ? exampleArt : null);
  if (design === 2) {
    ensureCalligraphyFontLoaded(calligraphyTheme, `${names} ${frontGreeting}`);
    renderCalligraphy(front, calligraphyTheme, names, frontGreeting);
  }
  else if (design === 3) renderGallery(front, galleryPhotos, frameCount, style);
  else renderFront(front, style, frontArt, names, { containArt: Boolean(illustrationUrl) });
  renderBack(back, style, {
    names,
    date: date ? new Intl.DateTimeFormat("ko-KR", { dateStyle: "long", timeStyle: "short" }).format(date) : "2027년 5월 22일 토요일 낮 12:00",
    venue: draft.venue || "아펠가모 광화문",
    address: draft.address || (draft.venue ? "" : "서울 종로구 종로1길 50"),
    greeting: backGreeting,
    border: calligraphyTheme?.border === true,
    nameFont: calligraphyTheme?.font || null,
  });
}

function renderOrderLabel() {
  const label = document.createElement("span");
  label.textContent = "이 엽서로 주문하기";
  if (selectedPostcard) {
    const amount = document.createElement("strong");
    amount.textContent = `${printPrices.get(design).get(Number(form.elements.quantity.value)).toLocaleString("ko-KR")}원`;
    label.append(" · ", amount);
  }
  pay.replaceChildren(label);
}

function updateOrderPrice() {
  const quantity = Number(form.elements.quantity.value);
  const label = selectedPostcard?.name || formats.get(design).label;
  orderPrice.textContent = `디자인 한 ${label} 엽서 ${quantity}장을 주문해 주세요.`;
  for (const button of gallery.children) {
    const row = postcardRows.find((item) => item.id === button.value);
    const format = postcardFormats[row.category];
    button.title = `${row.name} · ${quantity}장 ${won.format(printPrices.get(format).get(quantity))}`;
  }
}

function chooseDesign(index) {
  design = index;
  updateOrderPrice();
  if (!session) renderOrderLabel();
  for (const button of gallery.children) {
    const selected = button.value === selectedPostcard?.id;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("active", selected);
  }
  const portrait = orientations[index] === "portrait";
  for (const canvas of [front, back]) {
    const width = portrait ? 1200 : 1800;
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = portrait ? 1800 : 1200;
    }
  }
  document.getElementById("postcard-format-title").textContent = selectedPostcard ? selectedPostcard.name + " 엽서 제작" : formats.get(index).title;
  document.getElementById("postcard-front-caption").textContent = formats.get(index).caption;
  calligraphy.hidden = index !== 2;
  frames.hidden = index !== 3;
  photoField.hidden = photoHelp.hidden = index === 2;
  svgDownload.hidden = index !== 0 || !illustrationUrl;
  lineArt = photo && index === 0 ? (illustrationUrl ? photo : makeLineArt(photo, selectedStyle(), portrait)) : null;
  if (index === 2) applyCalligraphyInputDefaults(calligraphyThemes[calligraphyIndex]);
  updateOptions();
  render();
}

function updateOptions() {
  for (const button of calligraphy.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(Number(button.value) === calligraphyIndex));
  }
  for (const button of frames.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(Number(button.value) === frameCount));
    const tracks = `repeat(${button.value}, minmax(0, 1fr))`;
    const icon = button.firstElementChild;
    icon.style.gridTemplateColumns = orientations[3] === "landscape" ? tracks : "1fr";
    icon.style.gridTemplateRows = orientations[3] === "landscape" ? "1fr" : tracks;
  }
  for (const button of orientation.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.value === orientations[design]));
  }
  slots.replaceChildren();
  updatePhotoHelp();
  if (design !== 3) {
    photoAdd.hidden = false;
    photoAdd.disabled = design === 0 && Boolean(signedInAccount()) && illustrationQuota.loaded && illustrationQuota.remaining <= 0;
    photoAdd.setAttribute("aria-label", "앞면 사진 한 장 선택");
    return;
  }
  for (let i = 0; i < frameCount; i++) {
    const row = document.createElement("div");
    row.className = "postcard-slot";
    const label = document.createElement("span");
    label.textContent = galleryPhotos[i] ? `사진 ${i + 1} · ${galleryPhotos[i].name}` : `사진 ${i + 1} · 비어 있음`;
    row.append(label);
    if (galleryPhotos[i]) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "outline";
      remove.textContent = "삭제";
      remove.setAttribute("aria-label", `사진 ${i + 1} 삭제`);
      remove.onclick = () => {
        galleryPhotos[i] = null;
        resetDownloads();
        updateOptions();
        photoAdd.focus();
        render();
      };
      row.append(remove);
    }
    slots.append(row);
  }
  const empty = galleryPhotos.slice(0, frameCount).findIndex((image) => !image);
  photoAdd.hidden = empty === -1;
  photoAdd.disabled = false;
  photoAdd.setAttribute("aria-label", `갤러리 사진 ${empty + 1} 추가`);
}

function applyCalligraphyInputDefaults(theme) {
  const [frontText, backText] = theme.inputPhrase || theme.phrase;
  const next = {
    front: frontText || "",
    back: backText || frontText || "",
  };
  const frontInput = form.elements.frontGreeting;
  const backInput = form.elements.backGreeting;
  if (!frontInput.value || frontInput.value === calligraphyInputDefaults.front) frontInput.value = next.front;
  if (!backInput.value || backInput.value === calligraphyInputDefaults.back) backInput.value = next.back;
  calligraphyInputDefaults = next;
}

function resetDownloads() {
  downloads.hidden = true;
}

const postcardFormats = {line:0, calligraphy:2, gallery:3};
let postcardRows = [];
try {
  postcardRows = (await loadCatalog()).filter(row => row.kind === "postcard" && row.active === 1);
  if (!postcardRows.length) gallery.textContent = "이용 가능한 엽서 테마가 없습니다.";
} catch { gallery.textContent = "엽서 테마를 불러오지 못했습니다."; }
selectedPostcard = postcardRows[0];
for (const row of postcardRows) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tab";
  button.value = row.id;
  button.textContent = row.name;
  button.textContent = row.name;
  button.onclick = () => {
    resetDownloads();
    legacyDesign = null;
    selectedPostcard = row;
    chooseDesign(postcardFormats[row.category]);
    form.scrollIntoView({ block: "start" });
  };
  gallery.append(button);
}
if (!selectedPostcard) document.getElementById("postcard-studio").hidden = true;

for (const [index, theme] of calligraphyThemes.entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "postcard-option";
  button.value = index;
  const sample = document.createElement("span");
  sample.textContent = "마음";
  sample.className = "postcard-letter-sample";
  sample.style.fontFamily = theme.font;
  sample.style.color = theme.ink;
  sample.setAttribute("aria-hidden", "true");
  button.append(sample, theme.name);
  button.onclick = () => {
    calligraphyIndex = index;
    applyCalligraphyInputDefaults(theme);
    resetDownloads();
    updateOptions();
    render();
  };
  calligraphy.querySelector(".postcard-option-grid").append(button);
}

for (const count of [1, 2, 3]) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "postcard-option";
  button.value = count;
  const icon = document.createElement("span");
  icon.className = "postcard-frame-icon";
  icon.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i++) icon.append(document.createElement("i"));
  button.append(icon, `${count}단`);
  button.onclick = () => {
    frameCount = count;
    resetDownloads();
    updateOptions();
    render();
  };
  frames.querySelector(".postcard-option-grid").append(button);
}

for (const button of orientation.querySelectorAll("button")) {
  button.onclick = () => {
    orientations[design] = button.value;
    resetDownloads();
    chooseDesign(design);
  };
}

function bindAddressSearch(button, input) {
  if (!button || !input) return;
  button.onclick = () => {
    openRoadAddressSearch(input.value, (result) => {
      const address = result.roadAddress || result.jibunAddress || result.address;
      if (!address) return;
      input.value = address;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("modal").close();
    });
  };
}

bindAddressSearch(document.getElementById("postcard-address-search"), form.elements.address);
bindAddressSearch(document.getElementById("postcard-shipping-address-search"), form.elements.shippingAddress);

form.elements.quantity.addEventListener("change", () => {
  resetDownloads();
  updateOrderPrice();
  if (!session) renderOrderLabel();
});

form.addEventListener("input", (event) => {
  if (!fields.includes(event.target.name)) return;
  resetDownloads();
  render();
});

photoAdd.onclick = () => {
  if (design !== 3) {
    if (!signedInAccount()) {
      status.textContent = "로그인 후 이미지를 생성할 수 있습니다.";
      document.querySelector(".account-login")?.click();
      return;
    }
    if (illustrationQuota.loaded && illustrationQuota.remaining <= 0) {
      status.textContent = `한 계정당 사진 변경은 최대 ${illustrationQuota.limit}회까지 가능합니다. 엽서 제작 결제 후 다시 변경할 수 있습니다.`;
      return;
    }
  }
  form.elements.photo.click();
};
form.elements.photo.addEventListener("change", async () => {
  const file = form.elements.photo.files[0];
  if (!file) return;
  form.elements.photo.value = "";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024) {
    status.textContent = "15MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.";
    return;
  }
  const galleryUpload = design === 3;
  if (!galleryUpload && !signedInAccount()) {
    status.textContent = "로그인 후 이미지를 생성할 수 있습니다.";
    document.querySelector(".account-login")?.click();
    return;
  }
  if (!galleryUpload && illustrationQuota.loaded && illustrationQuota.remaining <= 0) {
    status.textContent = `한 계정당 사진 변경은 최대 ${illustrationQuota.limit}회까지 가능합니다. 엽서 제작 결제 후 다시 변경할 수 있습니다.`;
    return;
  }
  const slot = galleryPhotos.slice(0, frameCount).findIndex((image) => !image);
  if (galleryUpload && slot === -1) return;
  const version = ++uploadVersion;
  photoAdd.disabled = true;
  pay.disabled = true;
  status.textContent = galleryUpload ? "사진을 불러오는 중입니다." : "사진을 선화로 변환하는 중입니다.";
  try {
    const bitmap = await createImageBitmap(file);
    if (version !== uploadVersion) {
      bitmap.close();
      return;
    }
    const uploaded = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    uploaded.width = Math.max(1, Math.round(bitmap.width * scale));
    uploaded.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = uploaded.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, uploaded.width, uploaded.height);
    context.drawImage(bitmap, 0, 0, uploaded.width, uploaded.height);
    bitmap.close();
    if (galleryUpload) galleryPhotos[slot] = { image: uploaded, name: file.name };
    else {
      const api = postcardApiBase();
      const response = await fetch(api + "/api/postcard/illustration", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo: uploaded.toDataURL("image/jpeg", 0.85).split(",")[1], portrait: orientations[0] === "portrait" }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        document.querySelector(".account-login")?.click();
        throw new Error(result.error || "로그인 후 이미지를 생성할 수 있습니다.");
      }
      if (!response.ok) {
        if (typeof result.remaining === "number") {
          illustrationQuota = {
            limit: Number(result.limit ?? maxIllustrationChanges),
            used: Number(result.used ?? maxIllustrationChanges),
            remaining: Math.max(0, Number(result.remaining)),
            loaded: true,
          };
        }
        throw new Error(result.error || "일러스트 생성에 실패했습니다.");
      }
      const url = illustrationDataUrl(result.svg);
      const generated = await restoreImage(url);
      if (version !== uploadVersion) return;
      illustrationUrl = svgDownload.href = url;
      photo = generated;
      illustrationQuota = {
        limit: Number(result.limit ?? maxIllustrationChanges),
        used: Number(result.used ?? illustrationQuota.used + 1),
        remaining: Math.max(0, Number(result.remaining ?? maxIllustrationChanges - (illustrationQuota.used + 1))),
        loaded: true,
      };
    }
    resetDownloads();
    chooseDesign(design);
    status.textContent = galleryUpload
      ? "프레임에 사진을 추가했습니다."
      : `선화 변환을 완료했습니다. (남은 사진 변경 횟수: ${illustrationQuota.remaining} / ${illustrationQuota.limit}회)`;
  } catch (error) {
    if (version !== uploadVersion) return;
    status.textContent = error.message || "사진을 처리하지 못했습니다. 다시 시도해 주세요.";
  } finally {
    if (version === uploadVersion) {
      pay.disabled = false;
      updateOptions();
    }
  }
});



function saveSession() {
  sessionStorage.setItem(storageKey, JSON.stringify(session));
}

async function confirmOrder() {
  pay.disabled = true;
  status.textContent = "결제 상태를 확인 중입니다.";
  try {
    const result = await callPaymentApi("confirm", session.confirmation);
    if (result.product !== (session.product ?? "postcard") || result.orderId !== session.orderId) {
      throw new Error("엽서 주문과 결제 정보가 일치하지 않습니다.");
    }
    if (result.status === "DONE") {
      const savedOrders = JSON.parse(localStorage.getItem("onletter-payments") || "[]");
      savedOrders.unshift({ id: session.orderId, owner: sessionStorage.getItem("onletter-user") || "guest", paidAt: new Date().toISOString(), name: session.draft.shippingName, product: "엽서 제작", address: session.draft.shippingAddress, phone: session.draft.shippingPhone, status: "결제 완료", carrier: "", tracking: "" });
      localStorage.setItem("onletter-payments", JSON.stringify(savedOrders));
      sessionStorage.removeItem(storageKey);
      session = null;
      illustrationQuota = { limit: maxIllustrationChanges, used: 0, remaining: maxIllustrationChanges, loaded: Boolean(signedInAccount()) };
      refreshIllustrationQuota();
      status.textContent = "결제를 확인했습니다. 앞면과 뒷면 파일을 각각 내려받을 수 있으며, 이미지 생성 횟수가 3회로 초기화되었습니다.";
      downloads.hidden = false;
      pay.dataset.resetReady = "true";
      pay.textContent = "다시 만들기";
      return;
    }
    if (result.status === "WAITING_FOR_DEPOSIT") {
      status.textContent = "입금 대기 중입니다. 입금 후 결제 상태를 다시 확인해 주세요.";
    } else {
      status.textContent = "결제가 완료되지 않았습니다. 다시 주문해 주세요.";
      sessionStorage.removeItem(storageKey);
      session = null;
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (session && downloads.hidden) pay.textContent = "결제 상태 다시 확인";
    if (!session && pay.dataset.resetReady !== "true") renderOrderLabel();
    pay.disabled = false;
  }
}

async function startCheckout() {
  const draft = draftFields();
  const quantity = Number(form.elements.quantity.value);
  const selectedPhotos = galleryPhotos.slice(0, frameCount);
  const greetingLimits = { frontGreeting: 25, backGreeting: 15 };
  const invalidGreeting = ["frontGreeting", "backGreeting"].find((name) => draft[name].length < 10 || draft[name].length > greetingLimits[name]);
  if (requiredFields.some((name) => !draft[name]) || (design === 0 && !photo) || (design === 3 && selectedPhotos.some((item) => !item))) {
    status.textContent = design === 2 ? "예식 정보를 모두 입력해 주세요." : "필요한 사진을 모두 추가하고 예식 정보를 입력해 주세요.";
    return;
  }
  if (invalidGreeting) {
    status.textContent = invalidGreeting === "frontGreeting" ? "앞면 문구는 10~25자로 입력해 주세요." : "뒷면 문구는 10~15자로 입력해 주세요.";
    form.elements.namedItem(invalidGreeting).focus();
    return;
  }
  resetDownloads();
  dialog.querySelector("#postcard-payment-methods").replaceChildren();
  dialog.querySelector("#postcard-payment-agreement").replaceChildren();
  checkoutButton.disabled = true;
  checkoutButton.textContent = "결제하기";
  checkoutStatus.textContent = "결제 위젯을 불러오는 중입니다.";
  dialog.showModal();
  try {
    const order = await callPaymentApi("orders", { product: "postcard-print", quantity, format: design, postcardThemeId: selectedPostcard?.id, customerName: draft.shippingName, customerPhone: draft.shippingPhone, shippingAddress: draft.shippingAddress });
    if (!dialog.open) return;
    if (order.product !== "postcard-print" || order.quantity !== quantity) {
      throw new Error("제작 주문의 상품 또는 수량이 일치하지 않습니다.");
    }
    const TossPayments = await loadSdk();
    if (!dialog.open) return;
    const widgets = TossPayments(order.clientKey).widgets({ customerKey: TossPayments.ANONYMOUS });
    await widgets.setAmount({ currency: "KRW", value: order.amount });
    if (!dialog.open) return;
    await Promise.all([
      widgets.renderPaymentMethods({ selector: "#postcard-payment-methods", variantKey: "DEFAULT" }),
      widgets.renderAgreement({ selector: "#postcard-payment-agreement", variantKey: "AGREEMENT" }),
    ]);
    checkoutStatus.textContent = order.testMode
      ? "테스트 결제입니다. 실제 금액은 청구되지 않습니다."
      : `초대장 ${quantity}장 제작 주문입니다. 배송비가 포함됩니다.`;
    checkoutButton.textContent = `${won.format(order.amount)} 결제하기`;
    checkoutButton.disabled = false;
    checkoutButton.onclick = async () => {
      checkoutButton.disabled = true;
      const success = new URL(location.pathname, location.origin);
      success.searchParams.set("postcard", "success");
      success.hash = "postcard-studio";
      const fail = new URL(success);
      fail.searchParams.set("postcard", "fail");
      try {
        session = {
          orderId: order.orderId, token: order.token, product: order.product, quantity, postcardThemeId:selectedPostcard?.id, format: design, draft, calligraphyIndex, frameCount,
          galleryOrientation: orientations[3], lineArtOrientation: orientations[0], calligraphyOrientation: orientations[2],
          illustrationUrl: design === 0 ? illustrationUrl : null,
          photo: design === 0 && photo && !illustrationUrl ? photo.toDataURL("image/jpeg", 0.80) : null,
          galleryPhotos: design === 3 ? selectedPhotos.map(({ image, name }) => ({ src: image.toDataURL("image/jpeg", 0.80), name })) : [],
        };
        saveSession();
        await widgets.requestPayment({
          orderId: order.orderId, orderName: order.orderName, successUrl: success.href, failUrl: fail.href,
        });
      } catch {
        checkoutStatus.textContent = "결제 요청을 완료하지 못했습니다. 다시 시도해 주세요.";
        checkoutButton.disabled = false;
      }
    };
  } catch (error) {
    checkoutStatus.textContent = error.message;
  }
}

function resetPostcardStudio() {
  sessionStorage.removeItem(storageKey);
  session = null;
  photo = null;
  lineArt = null;
  illustrationUrl = null;
  svgDownload.hidden = true;
  svgDownload.removeAttribute("href");
  galleryPhotos = [null, null, null];
  downloads.hidden = true;
  delete pay.dataset.resetReady;
  chooseDesign(design);
  renderOrderLabel();
  status.textContent = signedInAccount()
    ? `새 엽서를 만들 수 있습니다. (남은 사진 변경 횟수: ${illustrationQuota.remaining} / ${illustrationQuota.limit}회)`
    : "";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (pay.dataset.resetReady === "true") {
    resetPostcardStudio();
    return;
  }
  if (session?.confirmation && downloads.hidden && pay.textContent === "결제 상태 다시 확인") {
    restoreDraft().then(confirmOrder).catch(() => {
      status.textContent = "저장된 엽서 작업을 복구하지 못했습니다.";
    });
    return;
  }
  startCheckout();
});

// Keep only standalone vector geometry in the downloadable model output.
function illustrationDataUrl(base64) {
  const xml = new TextDecoder().decode(Uint8Array.from(atob(base64), char => char.charCodeAt(0)));
  const root = new DOMParser().parseFromString(xml, "image/svg+xml").documentElement;
  const namespace = "http://www.w3.org/2000/svg";
  if (root.localName !== "svg" || root.namespaceURI !== namespace) throw new Error("SVG 형식이 올바르지 않습니다.");
  const elements = new Set("svg g defs clipPath path rect ellipse circle polygon polyline line title desc".split(" "));
  const attributes = new Set("xmlns id viewBox width height transform d points x y x1 y1 x2 y2 cx cy rx ry r fill stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit opacity fill-opacity stroke-opacity fill-rule clip-rule clip-path preserveAspectRatio".split(" "));
  for (const element of [root, ...root.querySelectorAll("*")]) {
    if (!elements.has(element.localName) || element.namespaceURI !== namespace) {
      element.remove();
      continue;
    }
    for (const attr of [...element.attributes]) {
      if (!attributes.has(attr.name) || (/url/i.test(attr.value) && !/^url\(#[\w.-]+\)$/.test(attr.value))) element.removeAttribute(attr.name);
    }
  }
  if (!root.querySelector("path,polygon,polyline,ellipse,circle,line,rect")) throw new Error("편집 가능한 벡터가 없습니다.");
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(root));
}

async function restoreImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const restored = document.createElement("canvas");
  restored.width = image.naturalWidth;
  restored.height = image.naturalHeight;
  restored.getContext("2d").drawImage(image, 0, 0);
  return restored;
}

async function restoreDraft() {
  for (const name of fields) form.elements.namedItem(name).value = name === "shippingPhone" ? formatContactPhone(session.draft[name] || "") : session.draft[name] ?? "";
  if (session.draft.greeting && !session.draft.frontGreeting && !session.draft.backGreeting) {
    form.elements.frontGreeting.value = session.draft.greeting;
    form.elements.backGreeting.value = session.draft.greeting;
  }
  form.elements.quantity.value = String(session.quantity ?? 100);
  const wasPortraitTab = session.format === 1;
  const format = formats.has(session.format) ? session.format : 0;
  legacyDesign = wasPortraitTab ? 1 : session.format === undefined ? session.design ?? 0 : null;
  calligraphyIndex = session.calligraphyIndex ?? 0;
  frameCount = session.frameCount ?? 2;
  orientations[3] = session.galleryOrientation ?? "landscape";
  orientations[0] = wasPortraitTab ? "portrait" : session.lineArtOrientation ?? "landscape";
  orientations[2] = session.calligraphyOrientation ?? "landscape";
  illustrationUrl = session.illustrationUrl;
  if (illustrationUrl) svgDownload.href = illustrationUrl;
  photo = illustrationUrl || session.photo ? await restoreImage(illustrationUrl || session.photo) : null;
  galleryPhotos = [null, null, null];
  for (const [index, item] of (session.galleryPhotos ?? []).entries()) {
    galleryPhotos[index] = { image: await restoreImage(item.src), name: item.name };
  }
  selectedPostcard = postcardRows.find(row => row.id === session.postcardThemeId) || postcardRows.find(row => postcardFormats[row.category] === format);
  chooseDesign(format);
}

async function resumeOrder() {
  const url = new URL(location.href);
  const outcome = url.searchParams.get("postcard");
  session = JSON.parse(sessionStorage.getItem(storageKey) || "null");
  if (outcome === "success") {
    if (!session || url.searchParams.get("orderId") !== session.orderId) {
      throw new Error("이 브라우저에서 시작한 엽서 주문을 찾을 수 없습니다.");
    }
    session.confirmation = {
      orderId: session.orderId, token: session.token,
      paymentKey: url.searchParams.get("paymentKey"), amount: Number(url.searchParams.get("amount")),
    };
    saveSession();
  }
  if (outcome) {
    for (const key of ["postcard", "orderId", "paymentKey", "amount", "code", "message"]) url.searchParams.delete(key);
    history.replaceState(null, "", url);
  }
  if (!session) return;
  if (outcome === "fail" || session.confirmation) await restoreDraft();
  if (outcome === "fail") status.textContent = "결제가 완료되지 않았습니다. 작업을 유지했으니 다시 시도할 수 있습니다.";
  if (session.confirmation) await confirmOrder();
}

downloads.addEventListener("click", (event) => {
  const side = event.target.dataset.postcardDownload;
  if (!side || downloads.hidden) return;
  (side === "front" ? front : back).toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `onletter-postcard-${side}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
});

if (selectedPostcard) chooseDesign(postcardFormats[selectedPostcard.category]);
exampleArt.addEventListener("load", () => {
  render();
}, { once: true });
exampleArt.src = new URL("../img/postcard-line-art.png", import.meta.url).href;
Promise.allSettled([
  document.fonts.ready,
  ...calligraphyThemes.map(({ font, phrase, phraseSize, inputPhrase }) =>
    document.fonts.load(
      `${phraseSize || 108}px ${font}`,
      [...phrase, ...(inputPhrase || []), form.elements.groom?.value, form.elements.bride?.value]
        .filter(Boolean)
        .join(" "),
    ),
  ),
]).then(() => {
  render();
});
document.fonts?.addEventListener?.("loadingdone", () => {
  if (design === 2) render();
});
window.addEventListener("onletter-auth-change", () => {
  loadMemberAddress();
  refreshIllustrationQuota();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) refreshIllustrationQuota();
});
refreshIllustrationQuota();
resumeOrder().catch((error) => { status.textContent = error.message; });
