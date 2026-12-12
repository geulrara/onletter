let catalogRequest;

export function loadCatalog() {
  if (!catalogRequest) {
    const base = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
      ? "http://127.0.0.1:8787"
      : document.querySelector('meta[name="payment-api-url"]').content;
    catalogRequest = fetch(base + "/api/catalog").then(response => {
      if (!response.ok) throw new Error("테마 목록 조회 실패");
      return response.json();
    }).catch(error => {
      catalogRequest = null;
      throw error;
    });
  }
  return catalogRequest;
}
