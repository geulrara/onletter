const themes = new Map();
let current = 0,
  filter = "all",
  editId = null;
const modal = document.getElementById("modal");
let favorites = JSON.parse(
  localStorage.getItem("onletter-favorites") || "[]",
);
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
function art(t, d) {
  return `<div class="invite ${t.style}">${t.id === 1 ? '<div class="cover"></div>' : `<div class="over">YOU ARE INVITED</div><div class="flower">${t.flower}</div><div class="script">${t.title}</div>`}<div class="names">${esc(d?.names || "아름 그리고 다운")}</div><div class="date">${esc(d?.date || "2027. 05. 22. SAT 12:00")}<br>${esc(d?.venue || "소중한 당신을 초대합니다")}</div></div>`;
}
function render() {
  const list = Array.from(themes.values()).filter(
    (t) =>
      filter === "all" ||
      (filter === "saved" ? favorites.includes(t.id) : t.cat === filter),
  );
  document.getElementById("cards").innerHTML = list.length
    ? list
        .map(
          (t) =>
            `<article class="card"><div class="thumb ${t.style === "photo-invite" ? "" : t.style}" data-preview-theme="${t.id}" role="button" tabindex="0" aria-label="${t.name} 미리보기">${t.tag ? `<span class="badge">${t.tag}</span>` : ""}<button class="heart" data-favorite-theme="${t.id}" aria-label="${t.name} 찜하기" aria-pressed="${favorites.includes(t.id)}">${favorites.includes(t.id) ? "♥" : "♡"}</button>${art(t)}</div><div class="card-info"><h3>${t.name}</h3><p>${t.en} · ${t.cat === "wedding" ? "웨딩" : t.cat === "baby" ? "돌잔치" : "파티 · 모임"}</p><span class="price">${money(t.price)}</span><button class="preview-btn" data-preview-theme="${t.id}">미리보기</button></div></article>`,
        )
        .join("")
    : "<p>아직 찜한 테마가 없어요. 마음에 드는 테마의 하트를 눌러보세요.</p>";
}
function favorite(id) {
  favorites = favorites.includes(id)
    ? favorites.filter((x) => x !== id)
    : [...favorites, id];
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
function checkout() {
  show(
    "결제하기",
    layout(
      `<div class="flow-label">미리보기 완료 · 결제</div><h3>초대장 제작을 시작할까요?</h3><div class="summary">${themes.get(current).name}<b>${money(themes.get(current).price)}</b><br>결제 방식 <b>데모 결제</b></div><p class="notice">현재 체험 버전입니다. 실제 결제가 진행되지 않으며 카드나 계좌 정보를 수집하지 않습니다.</p><label class="checks"><input type="checkbox" id="payagree"> 체험 결제임을 확인하고 진행합니다.</label><button class="primary wide" id="demo-payment">${money(themes.get(current).price)} 데모 결제</button>`,
    ),
  );
  document.getElementById("demo-payment").onclick = () => {
    if (!document.getElementById("payagree").checked) {
      toast("체험 결제 안내를 확인해주세요.");
      return;
    }
    editor({ names: invitationPreviewNames().join(" 그리고 ") });
  };
}
function editor(d = {}) {
  show(
    "초대장 정보 입력",
    `<div class="flow-label">${editId ? "초대장 수정" : "데모 결제 완료"} · ${themes.get(current).name}</div><form id="editor"><div class="fields"><label class="field">주인공 이름 *<input name="names" required maxlength="60" value="${esc(d.names || "")}" placeholder="예: 아름 그리고 다운"></label><label class="field">초대장 제목 *<input name="title" required maxlength="80" value="${esc(d.title || "")}" placeholder="예: 저희 결혼합니다"></label><label class="field">행사 날짜와 시간 *<input name="date" type="datetime-local" required value="${esc(d.date || "")}"></label><label class="field">행사 장소 *<input name="venue" required maxlength="100" value="${esc(d.venue || "")}" placeholder="예: 그랜드 하우스 가든홀"></label></div><label class="field">상세 주소<input name="address" maxlength="180" value="${esc(d.address || "")}" placeholder="찾아오실 주소를 입력해주세요"></label><label class="field">초대의 말 *<textarea name="message" required maxlength="1500" rows="4" placeholder="함께해 주시면 더없이 행복하겠습니다.">${esc(d.message || "")}</textarea></label><label class="checks"><input type="checkbox" required> 초대장 링크를 가진 사람이 입력한 내용을 볼 수 있음을 확인했습니다.</label><p class="notice">공유에 필요한 정보만 입력해주세요. 주민등록번호, 계좌번호 등 민감한 정보는 입력하지 마세요. 체험 링크는 내용을 주소에 담으며, 개인정보를 서버에 저장하지 않습니다.</p><button class="primary wide" type="submit">초대장 완성하고 링크 발급</button></form>`,
  );
  document.getElementById("editor").onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.theme = current;
    d.id = editId || crypto.randomUUID();
    let list = JSON.parse(
      localStorage.getItem("onletter-invites") || "[]",
    );
    list = list.filter((x) => x.id !== d.id);
    list.unshift(d);
    localStorage.setItem("onletter-invites", JSON.stringify(list));
    complete(d);
  };
}
function link(d) {
  const url = new URL(document.getElementById("theme-preview") ? "./index.html" : location.pathname, location.href);
  url.hash = "invite=" + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  return url.href;
}
function complete(d) {
  const url = link(d);
  show(
    "초대장이 완성되었어요",
    `<div class="invite-complete"><div class="flower">❧</div><h2>이제, 마음을 전할 시간.</h2><p class="desc">${esc(d.names)}님의 체험 초대장이 준비됐어요.</p><div class="linkbox">${esc(url.slice(0, 95))}…</div><div class="share-actions"><button class="primary" id="copy">링크 복사</button><a class="outline" href="${esc(url)}" target="_blank" rel="noopener">초대장 열기</a></div><p class="notice">링크를 받은 사람은 초대장을 열 수 있어요.<br>내 초대장에서 다시 열거나 수정할 수 있어요.</p></div>`,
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
  const list = JSON.parse(
    localStorage.getItem("onletter-invites") || "[]",
  );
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
  const d = JSON.parse(
    localStorage.getItem("onletter-invites") || "[]",
  ).find((x) => x.id === id);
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
function guest() {
  if (!location.hash.startsWith("#invite=")) return;
  try {
    const d = JSON.parse(
      decodeURIComponent(escape(atob(location.hash.slice(8)))),
    );
    if (!themes.get(d.theme) || !d.names || !d.title) throw Error();
    document.title = d.names + "님의 초대장";
    document.getElementById("app").innerHTML =
      `<article class="guest${d.theme === 3 ? " guest-night" : ""}"><div class="eyebrow">YOU ARE INVITED</div><div class="flower">${themes.get(d.theme).flower || "♡"}</div><h1>${esc(d.title)}</h1><h2>${esc(d.names)}</h2><p>${esc(d.date.replace("T", " "))}<br>${esc(d.venue)}</p><section><p>${esc(d.message)}</p></section><section><h3>오시는 길</h3><p>${esc(d.venue)}<br>${esc(d.address)}</p>${d.address ? `<a class="outline" target="_blank" rel="noopener" href="https://map.naver.com/p/search/${encodeURIComponent(d.address)}">지도에서 보기</a>` : ""}</section><p class="notice">온레터 · 체험 초대장</p></article>`;
  } catch {
    toast("초대장 링크가 올바르지 않습니다.");
  }
}

const previewSections = [
  "첫인사말",
  "슬라이드 갤러리",
  "연락처",
  "위치",
  "축의금",
  "방명록 쓰기",
];
const previewPhotos = [
  {
    url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=720&q=85",
    alt: "웨딩을 기념하는 두 사람",
  },
  {
    url: "https://images.unsplash.com/photo-1634419206077-b0546074b254?auto=format&fit=crop&w=720&q=85",
    alt: "웨딩 갤러리 두 번째 사진",
  },
].slice(0, 7);

let invitationPreview;
const defaultPreviewNames = ["아름", "다운"];

function invitationPreviewNames() {
  return invitationPreview.values.map(
    (value, index) => value.trim() || defaultPreviewNames[index],
  );
}

function preview(id) {
  current = id;
  editId = null;
  invitationPreview = {
    page: 0,
    photo: 0,
    values: [...defaultPreviewNames],
    guestbook: [],
  };
  const theme = themes.get(id);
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
          <h3>${theme.name}</h3>
          <p class="notice">이름을 입력하면 샘플 초대장에 바로 반영됩니다.</p>
          <div class="fields">
            <label class="field">첫 번째 이름<input id="preview-name-0" maxlength="30" value="아름"></label>
            <label class="field">두 번째 이름<input id="preview-name-1" maxlength="30" value="다운"></label>
          </div>
        </div>
        <div class="preview-actions">
          <nav class="preview-index" aria-label="미리보기 페이지 선택">
            ${previewSections.map((title, index) => `<button type="button" data-preview-page="${index}">${title}</button>`).join("")}
          </nav>
          <button class="primary wide" type="button" id="preview-checkout">이 테마로 만들기 · ${money(theme.price)}</button>
        </div>
      </div>
    </div>`;
  document.querySelectorAll("[data-preview-page]").forEach((button) => {
    button.onclick = () =>
      changePreviewPage(Number(button.dataset.previewPage));
  });
  document.getElementById("preview-checkout").onclick = checkout;
  defaultPreviewNames.forEach((_, index) => {
    document.getElementById("preview-name-" + index).oninput = (event) => {
      invitationPreview.values[index] = event.target.value;
      if ([0, 2, 4].includes(invitationPreview.page)) renderPreviewContent();
    };
  });
  document.getElementById("preview-prev").onclick = () =>
    changePreviewPage(invitationPreview.page - 1);
  document.getElementById("preview-next").onclick = () =>
    changePreviewPage(invitationPreview.page + 1);
  document.getElementById("preview-page").onkeydown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      changePreviewPage(
        invitationPreview.page + (event.key === "ArrowLeft" ? -1 : 1),
      );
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
  previous.disabled = index === 0;
  next.disabled = index === previewSections.length - 1;
  document.getElementById("preview-count").textContent =
    `${index + 1} / ${previewSections.length} · ${previewSections[index]}`;
  document.querySelectorAll("[data-preview-page]").forEach((button) => {
    if (Number(button.dataset.previewPage) === index)
      button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  renderPreviewContent();
  const page = document.getElementById("preview-page");
  page.scrollTop = 0;
  animatePreviewSlide(page, direction, 10);
  if (previous === document.activeElement && previous.disabled) next.focus();
  if (next === document.activeElement && next.disabled) previous.focus();
}

function renderPreviewContent() {
  const page = document.getElementById("preview-page");
  const names = invitationPreviewNames().map(esc);
  const title = previewSections[invitationPreview.page];
  const heading = `<div class="eyebrow">ON LETTER</div><h3>${title}</h3>`;
  switch (invitationPreview.page) {
    case 0:
      page.innerHTML = `<div class="eyebrow">YOU ARE INVITED</div>
        <div class="flower" aria-hidden="true">${themes.get(current).flower || "♡"}</div>
        <h3>${title}</h3><p class="sample-names">${names.join(" 그리고 ")}</p>
        <p>소중한 분들을 모시고 특별한 날을 함께하고 싶습니다.<br>함께해 주시면 더없이 행복하겠습니다.</p>
        <p>2027년 5월 22일 토요일 낮 12시</p>`;
      break;
    case 1:
      page.innerHTML =
        heading +
        `
        <img id="preview-photo" class="preview-gallery-img" alt="">
        <div class="preview-gallery-controls">
          <button id="preview-photo-prev" type="button">이전 사진</button>
          <span id="preview-photo-count" role="status"></span>
          <button id="preview-photo-next" type="button">다음 사진</button>
        </div>`;
      configurePreviewGallery(page);
      break;
    case 2:
      page.innerHTML =
        heading +
        `<p>행사에 대해 궁금한 점은 아래 연락처로 문의해 주세요.</p>
        <ul class="preview-rows">${names.map((name, index) => `<li><strong>${name}</strong><span>010-••••-000${index + 1} · 예시 연락처</span></li>`).join("")}</ul>`;
      break;
    case 3:
      page.innerHTML =
        heading +
        `
        <div class="preview-map"><span aria-hidden="true">⌖</span><strong>그랜드 하우스 가든홀</strong><p>서울특별시 중구 세종대로 110<br>예시 행사 장소 및 주소</p></div>
        <a href="https://map.naver.com/p/search/${encodeURIComponent("서울특별시 중구 세종대로 110")}" target="_blank" rel="noopener noreferrer">예시 주소 지도에서 보기</a>`;
      break;
    case 4:
      page.innerHTML =
        heading +
        `<p>마음 전하실 곳</p>
        <ul class="preview-rows">${names.map((name, index) => `<li><strong>${name} · 예금주</strong><span>예시은행 000-••••-000${index + 1}</span></li>`).join("")}</ul>
        <p>계좌번호는 미리보기용입니다.</p>`;
      break;
    case 5:
      page.innerHTML =
        heading +
        `<form class="preview-guestbook">
        <label>작성자<input name="author" maxlength="30" required></label>
        <label>축하 메시지<textarea name="message" rows="2" maxlength="200" required></textarea></label>
        <button type="submit">방명록 남기기</button>
      </form><p role="status" id="preview-guestbook-status">미리보기에서만 보이는 방명록입니다.</p>
      <ul class="preview-rows" id="preview-guestbook-entries"></ul>`;
      configurePreviewGuestbook(page);
      break;
  }
}

function configurePreviewGallery(page) {
  const photo = page.querySelector("#preview-photo");
  const count = page.querySelector("#preview-photo-count");
  function renderPhoto(direction = 0) {
    const image = previewPhotos[invitationPreview.photo];
    photo.src = image.url;
    photo.alt = image.alt;
    count.textContent = `${invitationPreview.photo + 1} / ${previewPhotos.length}`;
    animatePreviewSlide(photo, direction, 18);
  }
  page.querySelector("#preview-photo-prev").onclick = () => {
    invitationPreview.photo =
      (invitationPreview.photo + previewPhotos.length - 1) %
      previewPhotos.length;
    renderPhoto(-1);
  };
  page.querySelector("#preview-photo-next").onclick = () => {
    invitationPreview.photo =
      (invitationPreview.photo + 1) % previewPhotos.length;
    renderPhoto(1);
  };
  renderPhoto();
}

function configurePreviewGuestbook(page) {
  const entries = page.querySelector("#preview-guestbook-entries");
  function renderEntries() {
    entries.innerHTML = invitationPreview.guestbook
      .map(
        ({ author, message }) =>
          `<li><strong>${esc(author)}</strong><span>${esc(message)}</span></li>`,
      )
      .join("");
  }
  page.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const author = form.elements.author.value.trim();
    const message = form.elements.message.value.trim();
    const status = page.querySelector("#preview-guestbook-status");
    if (!author || !message) {
      status.textContent = "작성자와 축하 메시지를 입력해 주세요.";
      return;
    }
    invitationPreview.guestbook.unshift({ author, message });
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

async function initializeThemes() {
  const url = new URL("themes.json", document.currentScript.src);
  const cards = document.getElementById("cards");
  const previewMount = document.getElementById("theme-preview");
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Theme request failed: ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error("No themes were loaded");
    for (const theme of data) themes.set(theme.id, theme);
  } catch (error) {
    console.error(error);
    (previewMount || cards).innerHTML = '<p role="alert">테마를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</p>';
    return;
  }

  document.getElementById("close-modal").onclick = () => modal.close();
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
    return;
  }

  document.querySelectorAll("[data-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.dataset.filter;
        document
          .querySelectorAll(".tab")
          .forEach((x) => x.classList.toggle("active", x === b));
        render();
      }),
  );
  document.getElementById("my-invites").onclick = myInvites;
  document.getElementById("browse-themes").onclick = () =>
    document.getElementById("themes").scrollIntoView({ behavior: "smooth" });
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
  guest();
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#invite=")) guest();
  });
}

initializeThemes();
