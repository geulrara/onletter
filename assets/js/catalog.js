let catalogRequest;

export function loadCatalog() {
  if (!catalogRequest) {
    const base = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
      ? "http://127.0.0.1:8787"
      : document.querySelector('meta[name="payment-api-url"]').content;
    catalogRequest = fetch(base + "/api/catalog").then(response => {
      if (!response.ok) throw new Error("테마 목록 조회 실패");
      return response.json();
    }).catch(async error => {
      catalogRequest = null;
      if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw error;
      const response = await fetch(new URL("./themes.json", import.meta.url));
      if (!response.ok) throw error;
      const themes = await response.json();
      return [
        ...themes.map(({ id, name, cat, price }) => ({ id: String(id), kind: "invitation", name, category: cat, price, active: 1 })),
        ...[["4", "라인 아트", "line"], ["5", "캘리그라피", "calligraphy"], ["6", "갤러리", "gallery"]]
          .map(([id, name, category]) => ({ id, name, category, kind: "postcard", active: 1 })),
      ];
    });
  }
  return catalogRequest;
}
