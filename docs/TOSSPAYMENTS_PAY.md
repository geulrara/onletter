# 토스페이먼츠 결제위젯 V2 연동 가이드

[토스페이먼츠 공식 주문서형 연동 가이드](https://docs.tosspayments.com/guides/v2/payment-widget/integration)를 기준으로, **결제위젯 + 주문 생성·결제 승인 API**를 정적 웹사이트와 서버에 나눠 구현하는 방법을 설명합니다. 온레터는 브라우저에 결제위젯을 렌더링하고, Cloudflare Worker와 Durable Object에서 주문 저장 및 승인을 처리합니다.

## 1. 전체 흐름

1. 브라우저가 테마 또는 상품 ID를 **서비스의 주문 API**에 보냅니다.
2. 서버가 카탈로그에서 가격을 조회하고 주문번호·금액을 저장합니다. 브라우저가 보낸 가격을 결제 기준으로 삼지 않습니다.
3. 브라우저가 서버가 정한 금액으로 위젯에 결제수단과 약관을 표시하고 `requestPayment()`를 호출합니다.
4. 토스에서 결제수단 인증을 마치면 `successUrl`로 이동합니다. 브라우저는 받은 `paymentKey`, `orderId`, `amount`를 **서비스의 승인 API**에 전달합니다.
5. 서버가 주문 소유권과 금액을 검증한 뒤 토스 승인 API를 호출하고, 응답 상태를 저장합니다. **성공 URL에 도착한 것만으로는 결제 완료가 아닙니다.**

## 2. 키 및 환경 설정

| 설정 | 사용 위치 | 용도 |
| --- | --- | --- |
| `TOSS_CLIENT_KEY` | 서버 설정에서 읽고 주문 응답으로 브라우저에 제공 | 결제위젯 초기화. 주문서형 키는 `test_gck_` 또는 `live_gck_`로 시작 |
| `TOSS_SECRET_KEY` | 서버 비밀 설정에만 보관 | 결제 승인·조회 API의 Basic 인증. 주문서형 키는 `test_gsk_` 또는 `live_gsk_`로 시작 |
| `payment-api-url` | 운영 [미리보기 HTML](../preview.html)의 메타 태그 | 공개 Worker HTTPS 주소 |
| `ALLOWED_ORIGINS` | [Worker 설정](../worker/wrangler.toml) | 승인된 사이트 Origin에만 브라우저 응답 허용 |

개발자센터에서 **동일 상점·동일 환경**의 주문서형 키 쌍을 사용합니다. 테스트 키와 운영 키는 섞지 않습니다. 시크릿 키는 JavaScript, Git, URL 또는 로그에 넣지 않습니다. 운영 전환은 테스트 검증 및 상점의 계약·사용 가능한 결제수단 확인 이후에 진행합니다.

### 상점에서 발급한 키 확인 및 등록

1. 토스페이먼츠 개발자센터에 로그인하고 연동할 상점을 선택합니다. 전자결제 신청 전에는 개발 연동 체험 상점에서 제공하는 테스트 키만 확인할 수 있습니다.
2. 온레터에서 상점의 테스트 키가 필요한 경우 [온레터 상점의 테스트 API 키 화면](https://developers.tosspayments.com/1623640/accounts/2244808/phases/test/api-keys)을 엽니다. 해당 상점에 접근 권한이 필요합니다. 다른 프로젝트에서는 해당 상점을 선택한 뒤 **API 키 → 테스트**로 이동합니다. 자세한 절차는 [공식 API 키 확인 가이드](https://docs.tosspayments.com/reference/using-api/api-keys#api-%ED%82%A4-%ED%99%95%EC%9D%B8%ED%95%98%EA%B8%B0)를 참고합니다.
3. **주문서형·결제창형 연동 키**에서 동일 상점의 테스트 클라이언트 키와 시크릿 키를 한 쌍으로 확인합니다. **API 개별 연동 키**와 혼동하지 않습니다.
4. 실제 값을 넣어야 할 때도 문서나 코드에는 환경 변수 이름만 남깁니다. 시크릿 키 값은 로컬에서는 Git에서 제외된 Worker 비밀 설정에, 배포 환경에서는 Cloudflare Worker의 Secret에 `TOSS_SECRET_KEY`로 직접 등록합니다. 라이브 전환 시에는 테스트 링크가 아닌 해당 상점의 **라이브** 탭에서 키 쌍을 확인합니다.

> **API 키 이용 안내:** 시크릿 키를 외부에 노출하지 말아주세요. 문서·채팅·스크린샷·로그로 키 값을 공유하지 않습니다. 다른 담당자에게 접근이 필요하면 키를 전달하는 대신 개발자센터에서 해당 담당자에게 권한을 부여합니다.

온레터 로컬에서는 [비밀 설정 예시](../worker/.dev.vars.example)를 바탕으로 Worker의 로컬 비밀 파일을 작성한 뒤 다음을 각각 실행합니다.

```sh
node tools/serve.cjs
npx wrangler dev --config worker/wrangler.toml
```

Windows PowerShell에서 실행 정책으로 `npx`가 차단되면 `npx.cmd`를 사용합니다. [로컬 미리보기](http://127.0.0.1:3000/preview.html?theme=0)는 Worker의 `127.0.0.1:8787`을 호출합니다. 공개 배포에서는 Cloudflare Worker의 비밀 설정에 키를 등록하고, 실제 사이트 Origin과 Worker URL을 연결합니다. CORS는 브라우저 응답 정책이며 주문 소유권 검증을 대신하지 않습니다.

## 3. 주문 API와 위젯 연결

온레터의 [결제 Worker](../worker/payments.js)는 `POST /payments/orders`에 `{ "themeId": 0 }`을 받습니다. [테마 카탈로그](../assets/js/themes.json)에서 가격을 읽고, Durable Object에 주문을 저장한 뒤 `orderId`, `orderName`, `amount`, `themeId`, `token`, 공개 `clientKey`, `testMode`를 반환합니다. `token`은 승인 시 같은 주문을 만든 브라우저인지 확인하는 데 쓰며, 결제 URL에 넣지 않습니다.

[브라우저 구현](../assets/js/slides.js)은 `https://js.tosspayments.com/v2/standard`의 SDK를 사용합니다. 아래 예시는 주문 응답과 결제수단·약관 컨테이너를 준비한 뒤 실행하는 부분입니다.

```js
const toss = TossPayments(order.clientKey);
const widgets = toss.widgets({ customerKey: TossPayments.ANONYMOUS });
await widgets.setAmount({ currency: "KRW", value: order.amount });
await Promise.all([
  widgets.renderPaymentMethods({ selector: "#payment-methods", variantKey: "DEFAULT" }),
  widgets.renderAgreement({ selector: "#payment-agreement", variantKey: "AGREEMENT" }),
]);

// 두 영역을 렌더링한 뒤 결제 버튼의 클릭 핸들러에서 호출합니다.
await widgets.requestPayment({
  orderId: order.orderId,
  orderName: order.orderName,
  successUrl,
  failUrl,
});
```

`successUrl`과 `failUrl`은 절대 URL로 지정합니다. `DEFAULT`와 `AGREEMENT`는 온레터가 쓰는 UI 설정 키로, 다른 상점에서는 어드민의 설정과 일치시킵니다. 회원 결제에는 이메일 등 추측 가능한 정보 대신 서버에서 정한 고유 `customerKey`를 사용합니다. 로딩 중과 결제 요청 중에는 버튼을 비활성화해 중복 클릭을 막습니다.

## 4. 승인 API와 결제 상태

1. 성공 URL에서 읽은 `paymentKey`, `orderId`, `amount`에 주문 토큰을 붙여 `POST /payments/confirm`으로 보냅니다. 온레터는 브라우저의 `sessionStorage`에 주문 토큰을 저장하고, 승인에 필요한 값을 보관한 뒤 결제 쿼리 파라미터를 URL에서 제거합니다.
2. 서버는 저장된 주문번호·토큰을 확인하고, 저장 금액과 요청 금액이 다르면 **토스 승인 API를 호출하지 않습니다**.
3. 서버만 `POST https://api.tosspayments.com/v1/payments/confirm`을 호출합니다. 본문은 `{ paymentKey, orderId, amount }`이며, 인증 형식은 `Authorization: Basic <Base64(시크릿 키 + ':')>`입니다. 공식 가이드에 따라 인증 완료 후 **10분 이내**에 승인합니다.
4. 응답의 `orderId`, `paymentKey`, `totalAmount`를 대조한 뒤 결제 상태를 저장합니다. `DONE`일 때만 결제 완료로 처리합니다. `WAITING_FOR_DEPOSIT`은 가상계좌 입금 대기 상태로, 계좌 발급 성공을 결제 완료로 해석하면 안 됩니다.

타임아웃이나 중복 요청 이후에는 승인 여부가 불명확할 수 있습니다. 온레터는 주문 단위로 승인 요청을 직렬화하고, 주문번호로 동일한 `Idempotency-Key`를 사용합니다. 이미 처리된 결제나 일부 서버 오류는 토스의 주문번호 조회 API(`GET /v1/payments/orders/{orderId}`)로 상태를 확인합니다. 재시도 시 새 주문번호를 무조건 발급하거나, 토스 응답 확인 전에 결제 실패·성공을 확정하지 않습니다.

**현재 온레터 범위:** 승인된 주문은 같은 탭에서 초대장 편집기로 이어집니다. 가상계좌는 입금 후 사용자가 상태를 다시 확인합니다. 초대장 공유 링크 발급에는 서버 측 결제 권한 검증이 아직 없습니다. 결제가 유료 기능의 접근 조건이라면 서버에서 발급·열람 권한을 검사해야 합니다. 비동기 입금·취소 상태를 자동 반영하려면 웹훅과 서버 상태 동기화도 별도로 구현합니다.

## 5. 검증과 문제 해결

| 점검 항목 | 기대 결과 |
| --- | --- |
| 테스트 키로 주문 생성 | 온레터 주문 API `201`, `testMode: true`, 서버 카탈로그의 금액과 일치 |
| 결제위젯 표시 | 결제수단과 약관이 모두 표시된 뒤 결제 버튼 활성화 |
| 인증·승인 성공 | 성공 URL로 돌아온 뒤 서버 승인 결과가 `DONE`이고, 해당 주문의 편집기로 이동 |
| 결제 취소·인증 실패 | 실패 흐름으로 이동하고 결제 완료나 편집기 진입으로 처리하지 않음 |
| 금액 불일치·잘못된 토큰 | 서비스 서버에서 거절하고 토스 승인 API를 호출하지 않음 |
| 새로고침·응답 타임아웃 | 같은 주문을 기준으로 상태를 확인하며 중복 승인이나 중복 발급 없음 |
| 가상계좌 | 계좌 발급 직후에는 입금 대기, 실제 입금 확인 후에만 완료 |

- **`503` — 결제 서비스가 설정되지 않음:** Worker에 두 키가 등록됐는지, 주문서형 테스트/운영 키가 같은 환경인지 확인합니다.
- **위젯 초기화 실패:** 공식 SDK·위젯 iframe 네트워크 요청, 공개 클라이언트 키, 위젯 UI 설정 키, 팝업·브라우저 환경을 확인합니다. 주문 생성 성공은 위젯 또는 승인 성공을 보장하지 않습니다.
- **`UNAUTHORIZED_KEY`:** 주문서형 시크릿 키인지, Basic 인증에서 끝의 `:`까지 인코딩했는지 확인합니다.
- **`NOT_FOUND_PAYMENT_SESSION`:** 인증부터 승인까지 경과 시간과 원래의 주문번호·결제 키, 클라이언트 키와 시크릿 키의 쌍을 확인합니다.

온레터 공개 환경에서는 테스트 모드 주문 생성까지 확인했습니다. 앞선 통합 브라우저 검증에서 위젯 로드가 중단돼 **실제 토스 테스트 승인 완료는 확인하지 못했습니다.**

## 공식 레퍼런스

- [토스페이먼츠 결제위젯 V2 — 주문서형 연동](https://docs.tosspayments.com/guides/v2/payment-widget/integration)
- [토스페이먼츠 JavaScript SDK V2](https://docs.tosspayments.com/sdk/v2/js)
- [토스페이먼츠 코어 API — 결제 승인·조회·Payment 객체](https://docs.tosspayments.com/reference)
- [토스페이먼츠 API 키 가이드](https://docs.tosspayments.com/reference/using-api/api-keys)
- [토스페이먼츠 테스트 환경 설정](https://docs.tosspayments.com/guides/v2/get-started/environment)
