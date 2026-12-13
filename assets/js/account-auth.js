(() => {
  const dialog = document.createElement("dialog");
  dialog.id = "account-login-dialog";
  dialog.className = "account-auth-dialog";
  dialog.innerHTML = `
    <form method="dialog" class="account-auth-head">
      <div>
        <p class="account-auth-eyebrow">ONLETTER ACCOUNT</p>
        <h2>로그인</h2>
      </div>
      <button class="account-auth-close" value="cancel" aria-label="닫기">×</button>
    </form>
    <p class="account-auth-description" id="account-auth-description">내 초대장과 주문 내역을 확인해요.</p>
    <form id="account-auth-form" class="account-auth-form" novalidate>
      <label>아이디<input name="id" data-login-id pattern="(?:[A-Za-z0-9_]|-){6,15}" minlength="6" maxlength="15" title="영문, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요." autocapitalize="none" spellcheck="false" required autocomplete="username" /><p class="account-auth-description account-auth-field-message" data-field-message="id" role="alert"><span aria-hidden="true">!</span>아이디를 입력해 주세요.</p></label>
      <label>비밀번호<input name="password" type="password" required autocomplete="current-password" /><p class="account-auth-description account-auth-field-message" data-field-message="password" role="alert"><span aria-hidden="true">!</span>비밀번호를 입력해 주세요.</p></label>
      <div class="account-role-toggle" role="tablist" aria-label="로그인 유형">
        <button type="button" class="active" role="tab" aria-selected="true" data-role="user">회원</button>
        <button type="button" role="tab" aria-selected="false" data-role="admin">관리자</button>
      </div>
      <button class="primary cta" type="submit" id="account-auth-submit">회원으로 로그인</button>
      <p class="account-auth-status" id="account-auth-status" role="status"></p>
    </form>`;
  document.body.append(dialog);

  let role = "user";
  const form = dialog.querySelector("#account-auth-form");
  const status = dialog.querySelector("#account-auth-status");
  const description = dialog.querySelector("#account-auth-description");
  const submit = dialog.querySelector("#account-auth-submit");
  const fieldMessages = {
    id: dialog.querySelector('[data-field-message="id"]'),
    password: dialog.querySelector('[data-field-message="password"]'),
  };
  async function loginRequest(body) {
    const base = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
      ? "http://127.0.0.1:8787"
      : document.querySelector('meta[name="payment-api-url"]')?.content.trim() || "";
    try {
      return await fetch(`${base}/api/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (error) {
      throw new Error("로그인 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.", { cause: error });
    }
  }

  function setRole(nextRole) {
    role = nextRole;
    dialog.querySelectorAll("[data-role]").forEach((button) => {
      const selected = button.dataset.role === role;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
    });
    description.textContent =
      role === "user" ? "내 초대장과 주문 내역을 확인해요." : "초대장과 주문을 관리하는 관리자 공간이에요.";
    submit.textContent = `${role === "user" ? "회원으로" : "관리자로"} 로그인`;
    status.textContent = "";
  }

  const idPattern = /^[A-Za-z0-9_-]{6,15}$/;
  const defaultFieldMessages = {
    id: "아이디를 입력해 주세요.",
    password: "비밀번호를 입력해 주세요.",
  };

  function updateFieldMessage(name, visible, text = null) {
    fieldMessages[name].lastChild.textContent = text || defaultFieldMessages[name];
    fieldMessages[name].classList.toggle("is-visible", visible);
    form.elements[name]?.classList.toggle("is-error", visible);
  }

  function validateLoginIdField(isSubmit = false) {
    const value = form.elements.id.value.trim();
    if (!value) {
      updateFieldMessage("id", isSubmit, defaultFieldMessages.id);
      return false;
    }
    if (!idPattern.test(value)) {
      updateFieldMessage("id", true, "영문, 숫자, 하이픈(-), 밑줄(_)만 사용하여 6~15자로 입력해 주세요.");
      return false;
    }
    updateFieldMessage("id", false);
    return true;
  }

  function validateLoginPasswordField(isSubmit = false) {
    const value = form.elements.password.value;
    if (!value.trim()) {
      updateFieldMessage("password", isSubmit, defaultFieldMessages.password);
      return false;
    }
    updateFieldMessage("password", false);
    return true;
  }

  document.addEventListener("click", (event) => {
    const loginButton = event.target.closest(".account-login");
    if (!loginButton) return;
    event.preventDefault();
    setRole("user");
    form.reset();
    Object.keys(fieldMessages).forEach((name) => updateFieldMessage(name, false));
    status.classList.remove("is-loading");
    status.textContent = "";
    dialog.showModal();
    form.elements.id.focus();
  });

  dialog.querySelector(".account-role-toggle").addEventListener("click", (event) => {
    const button = event.target.closest("[data-role]");
    if (button) setRole(button.dataset.role);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const idOk = validateLoginIdField(true);
    const passwordOk = validateLoginPasswordField(true);
    if (!idOk) {
      form.elements.id.focus();
      return;
    }
    if (!passwordOk) {
      form.elements.password.focus();
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    status.classList.add("is-loading");
    status.textContent = "로그인 중입니다.";
    submit.disabled = true;
    try {
      const response = await loginRequest({ loginId: data.id.trim(), password: data.password });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "로그인에 실패했습니다.");
      if (role === "admin" && result.user?.role !== "admin") throw new Error("관리자 계정으로 로그인해 주세요.");
      if (role === "user" && result.user?.role === "admin") throw new Error("회원 계정으로 로그인해 주세요.");
      if (role === "admin") {
        sessionStorage.setItem("onletter-admin", result.user.loginId);
        location.assign("./admin/index.html");
      } else {
        sessionStorage.removeItem("onletter-admin");
        sessionStorage.setItem("onletter-user", result.user.loginId);
        submit.disabled = false;
        status.classList.remove("is-loading");
        status.textContent = "";
        dialog.close();
        window.dispatchEvent(new CustomEvent("onletter-auth-change", { detail: { user: result.user } }));
      }
    } catch (error) {
      status.classList.remove("is-loading");
      status.textContent = error.message;
      submit.disabled = false;
    }
  });

  form.elements.id.addEventListener("login-id-blocked", (event) => {
    updateFieldMessage(
      "id",
      true,
      event.detail?.hangul
        ? "아이디에는 한글을 입력할 수 없어요."
        : "영문, 숫자, 하이픈(-), 밑줄(_)만 입력할 수 있어요.",
    );
  });

  form.elements.id.addEventListener("blur", () => {
    if (form.elements.id.dataset.loginIdResetting === "true") return;
    if (form.elements.id.dataset.loginIdBlocked === "true" && !form.elements.id.value.trim()) return;
    validateLoginIdField(false);
  });

  form.elements.password.addEventListener("blur", () => {
    if (form.elements.password.value) validateLoginPasswordField(false);
  });

  form.addEventListener("input", (event) => {
    if (event.target.dataset.loginIdResetting === "true") return;
    if (event.target.name === "id") {
      if (event.target.dataset.loginIdBlocked === "true") {
        const isValidChange =
          event.inputType?.startsWith("deleteContent") ||
          (typeof event.data === "string" && event.data.length > 0 && /^[A-Za-z0-9_-]+$/.test(event.data));
        if (!isValidChange) return;
        delete event.target.dataset.loginIdBlocked;
      }
      const value = event.target.value.trim();
      if (!value || idPattern.test(value)) updateFieldMessage("id", false);
      return;
    }
    if (event.target.name === "password" && event.target.value.trim()) {
      updateFieldMessage("password", false);
    }
  });
})();
