const emailFields = document.querySelector("#signup-email");
const localPart = document.querySelector("#email-local");
const domain = document.querySelector("#email-domain");
const codeRow = document.querySelector("#code-row");
const code = document.querySelector("#email-code");
const send = document.querySelector("#email-send");
const confirmCode = document.querySelector("#code-confirm");
const message = document.querySelector("#email-message");
let challenge = "", proof = "", revision = 0;
const emailAddress = () => localPart.value.trim() + "@" + domain.value;
function resetVerification() {
  revision++;
  challenge = proof = code.value = message.textContent = "";
  codeRow.hidden = true;
  send.disabled = confirmCode.disabled = false;
  send.textContent = "인증하기";
  authForm.querySelector('[type="submit"]').disabled = mode === "signup";
}
function setEmailMode() {
  emailFields.hidden = emailFields.disabled = mode !== "signup";
  resetVerification();
}
localPart.oninput = domain.onchange = resetVerification;
async function verifyEmail(sending) {
  if (!localPart.reportValidity() || !domain.reportValidity()) return;
  if (!sending && !/^\d{6}$/.test(code.value)) {
    message.textContent = "6자리 인증번호를 입력해 주세요.";
    code.focus();
    return;
  }
  const version = ++revision;
  send.disabled = confirmCode.disabled = true;
  message.textContent = sending ? "인증번호를 보내고 있습니다." : "인증번호를 확인하고 있습니다.";
  try {
    const result = await api("/api/auth/email/" + (sending ? "send" : "verify"), {
      method:"POST", body:JSON.stringify({email:emailAddress(), challenge, code:code.value})
    });
    if (version !== revision) return;
    if (sending) {
      challenge = result.challenge;
      code.value = "";
      codeRow.hidden = false;
      send.textContent = "재전송";
      message.textContent = "이메일로 보낸 6자리 인증번호를 10분 이내에 입력해 주세요.";
      code.focus();
    } else {
      proof = result.proof;
      codeRow.hidden = true;
      message.textContent = "이메일 인증이 완료되었습니다.";
      authForm.querySelector('[type="submit"]').disabled = false;
    }
  } catch (error) {
    if (version === revision) message.textContent = error.message;
  } finally {
    if (version === revision) send.disabled = confirmCode.disabled = Boolean(proof);
  }
}
send.onclick = () => verifyEmail(true);
confirmCode.onclick = () => verifyEmail(false);
