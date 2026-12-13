function cleanLoginId(value) {
  return value.replace(/[^A-Za-z0-9_-]/g, "");
}

function notifyBlockedLoginId(input, rawValue) {
  input.dispatchEvent(
    new CustomEvent("login-id-blocked", {
      bubbles: true,
      detail: {
        hangul: /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(rawValue),
        data: rawValue,
      },
    }),
  );
}

function trackComposingLoginId(event) {
  const input = event.target;
  if (!input.matches?.("input[data-login-id]")) return;
  if (typeof event.data === "string" && /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(event.data)) {
    input.dataset.loginIdLastComposing = event.data;
  }
}

function blockDisallowedLoginIdInput(event) {
  const input = event.target;
  if (!input.matches?.("input[data-login-id]")) return;
  if (typeof event.data === "string" && /[^A-Za-z0-9_-]/.test(event.data)) {
    if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(event.data)) {
      input.dataset.loginIdLastComposing = event.data;
    }
    if (event.cancelable && !event.isComposing && event.inputType !== "insertCompositionText") {
      event.preventDefault();
      input.dataset.loginIdBlocked = "true";
      notifyBlockedLoginId(input, event.data);
    }
  }
}

function filterLoginId(event) {
  const input = event.target;
  if (!input.matches?.("input[data-login-id]")) return;
  if (input.dataset.loginIdResetting === "true") return;
  const value = input.value;
  const cleaned = cleanLoginId(value);
  if (cleaned === value) {
    if (event.type === "compositionend" && input.dataset.loginIdLastComposing) {
      const raw = input.dataset.loginIdLastComposing;
      delete input.dataset.loginIdLastComposing;
      input.dataset.loginIdBlocked = "true";
      notifyBlockedLoginId(input, raw);
    }
    return;
  }
  const lastComposing = input.dataset.loginIdLastComposing || "";
  delete input.dataset.loginIdLastComposing;
  const cursor = cleanLoginId(value.slice(0, input.selectionStart ?? value.length)).length;
  input.value = cleaned;
  input.dataset.loginIdBlocked = "true";
  if (event.isComposing) {
    input.dataset.loginIdResetting = "true";
    input.blur();
    input.focus({ preventScroll: true });
    delete input.dataset.loginIdResetting;
  }
  input.setSelectionRange(cursor, cursor);
  notifyBlockedLoginId(input, /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(value) ? value : lastComposing || value);
}

document.addEventListener("compositionupdate", trackComposingLoginId, true);
document.addEventListener("beforeinput", blockDisallowedLoginIdInput, true);
document.addEventListener("input", filterLoginId, true);
document.addEventListener("compositionend", filterLoginId, true);
