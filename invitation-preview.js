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
  const theme = themes[id];
  show(
    "테마 미리보기",
    `
    <div class="preview-workspace">
      <div class="preview-stage">
        <div class="preview-device" data-theme="${id}">
          <article id="preview-page" class="preview-page" tabindex="0" aria-label="초대장 미리보기"></article>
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
          <button class="primary wide" type="button" onclick="checkout()">이 테마로 만들기 · ${money(theme.price)}</button>
        </div>
      </div>
    </div>`,
  );
  document.querySelectorAll("[data-preview-page]").forEach((button) => {
    button.onclick = () =>
      changePreviewPage(Number(button.dataset.previewPage));
  });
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
        <div class="flower" aria-hidden="true">${themes[current].flower || "♡"}</div>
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
  function renderPhoto() {
    const image = previewPhotos[invitationPreview.photo];
    photo.src = image.url;
    photo.alt = image.alt;
    count.textContent = `${invitationPreview.photo + 1} / ${previewPhotos.length}`;
  }
  page.querySelector("#preview-photo-prev").onclick = () => {
    invitationPreview.photo =
      (invitationPreview.photo + previewPhotos.length - 1) %
      previewPhotos.length;
    renderPhoto();
  };
  page.querySelector("#preview-photo-next").onclick = () => {
    invitationPreview.photo =
      (invitationPreview.photo + 1) % previewPhotos.length;
    renderPhoto();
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
