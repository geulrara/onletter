let sdkRequest;

export function loadSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (!sdkRequest) {
    sdkRequest = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.tosspayments.com/v2/standard";
      script.onload = () => window.TossPayments ? resolve(window.TossPayments) : reject(new Error("결제 위젯을 불러오지 못했습니다."));
      script.onerror = () => {
        script.remove();
        reject(new Error("결제 위젯을 불러오지 못했습니다."));
      };
      document.head.append(script);
    }).catch((error) => {
      sdkRequest = null;
      throw error;
    });
  }
  return sdkRequest;
}
