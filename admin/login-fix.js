const adminLoginForm = document.getElementById("login-form");
if (adminLoginForm) {
  const adminApiBase = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? "http://127.0.0.1:8787"
    : document.querySelector('meta[name="payment-api-url"]').content;
  adminLoginForm.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(adminLoginForm));
    const status = document.getElementById("login-status");
    try {
      const response = await fetch(`${adminApiBase}/api/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId: data.id, password: data.password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.user?.role !== "admin") {
        throw new Error(result.error || "관리자 계정 또는 로그인 정보가 올바르지 않습니다.");
      }
      sessionStorage.setItem("onletter-admin", result.user.loginId);
      location.replace("./index.html");
    } catch (error) {
      status.textContent = error.message;
    }
  };
}
