# 온레터

온레터는 결혼식, 돌잔치, 파티와 모임을 위한 모바일 초대장 서비스입니다. 행사에 어울리는 테마를 고르고 이름, 날짜, 장소, 초대의 말을 담아 나만의 초대장을 만들어 보세요. 완성한 초대장은 링크로 공유할 수 있습니다.

## 이용 방법

1. **테마 고르기** — 초대장 테마에서 행사 종류별 디자인을 살펴보세요. 마음에 드는 테마는 하트를 눌러 찜할 수 있습니다.
2. **미리보기** — 테마를 선택해 미리보기 페이지로 이동하세요. 이름을 입력해 샘플에 어떻게 표시되는지 확인하고, 이전·다음 버튼으로 인사말, 사진 갤러리, 위치 등 각 슬라이드를 둘러볼 수 있습니다.
3. **초대장 만들기** — ‘이 테마로 만들기’를 누르고 토스페이먼츠 결제를 진행하세요. 결제가 승인되면 초대장 정보를 입력하고 공유 링크를 발급할 수 있습니다.
4. **링크 공유하기** — 완성 화면에서 링크를 복사해 초대할 분에게 보내세요. 내용을 수정하려면 같은 브라우저에서 ‘내 초대장’을 열고, 수정 후 새로 발급된 링크를 공유해 주세요.

## 화면 너비별 테마 카드 배치

테마 목록은 화면이 넓어질수록 한 행에 더 많은 카드를 표시합니다.

| 브라우저 화면 너비 | 한 행의 카드 수 |
| --- | ---: |
| 480px 미만 | 1개 |
| 480px 이상, 800px 미만 | 2개 |
| 800px 이상, 1024px 미만 | 3개 |
| 1024px 이상 | 4개 |

테마 카드와 미리보기 슬라이드는 모두 가로 9:세로 16 비율입니다. 미리보기는 너비 380~480px로 표시되며, 380px보다 좁은 화면에서는 미리보기 영역만 가로로 스크롤할 수 있습니다. 배치 기준은 [style.css](assets/css/pages/style.css)에 정의되어 있습니다.

## 결제 안내

결제 금액은 주문서에 표시됩니다. 테스트 결제인 경우 주문서에 별도로 표시되며 실제 금액이 청구되지 않습니다.

## 체험 초대장 보관 및 공유

만든 초대장은 사용한 브라우저에 저장됩니다. 입력한 초대장 내용은 발급된 링크에 포함되며, 링크를 받은 사람이 열람할 수 있습니다. 초대장을 만들 때는 공유에 필요한 정보만 입력해 주세요.

## 서비스 문의

온레터 이용 중 궁금한 점이나 불편한 점은 아래 이메일로 알려주세요.

[geulrara@kakao.com](https://mail.google.com/mail/?view=cm&fs=1&to=geulrara%40kakao.com)

## 파일 구조

```text
.
├── index.html
├── preview.html
├── README.md
├── themes/
│   ├── type_01.html
│   ├── type_02.html
│   ├── type_03.html
│   └── type_04.html
├── assets/
│   ├── css/
│   │   ├── style.css
│   │   ├── type_01.css
│   │   ├── type_02.css
│   │   ├── type_03.css
│   │   └── type_04.css
│   ├── img/
│   │   ├── logo.svg
│   │   └── logo_symbol.png
│   └── js/
│       ├── slides.js
│       ├── themes.json
│       ├── type_01.js
│       ├── type_01.json
│       ├── type_02.js
│       ├── type_02.json
│       ├── type_03.js
│       ├── type_03.json
│       ├── type_04.js
│       └── type_04.json
├── docs/
│   ├── CSS-FORMATTING.md
│   ├── HTML-FORMATTING.md
│   ├── JS-FORMATTING.md
│   └── PRETTIER-SETUP.md
├── tools/
│   └── prettier-css.cjs
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── .gitignore
├── .nojekyll
├── .prettierrc.json
├── package.json
└── package-lock.json
```

- [index.html](index.html)은 온레터의 메인 페이지입니다. 로고, 파비콘, 스타일과 스크립트는 `assets/`에서 불러옵니다.
- [preview.html](preview.html?theme=0)은 선택한 테마의 슬라이드를 표시하는 미리보기 페이지입니다.
- [slides.js](assets/js/slides.js)는 [themes.json](assets/js/themes.json)의 카탈로그와 `type_01.json`~`type_04.json`의 테마별 데이터, 테마 템플릿을 읽어 미리보기와 초대장 제작 흐름을 처리합니다. `type_01.js`~`type_04.js`는 각 테마의 첫 슬라이드와 전용 동작을 등록합니다.
- 각 테마의 HTML, CSS, JS, JSON은 각각 `themes/type_NN.html`, `assets/css/themes/type_NN.css`, `assets/js/type_NN.js`, `assets/js/type_NN.json`에서 관리합니다. 카탈로그 ID 0~3은 `type_01`~`type_04`에 대응하며, 공통 레이아웃과 기능은 `style.css`와 `slides.js`에 둡니다.
- 생성된 초대장은 행사일 다음 날 현지 자정에 만료됩니다. 앱은 만료된 초대장 데이터를 브라우저 저장소에서 정리하고, 발급 링크도 만료 후 화면 표시를 차단합니다. 링크 내용은 URL에 포함되므로 링크 문자열 자체는 브라우저 기록이나 수신자 기기에서 제거할 수 없습니다.
- 메인 히어로는 `themes.json`의 `BEST` 테마를 초대장 카드로 표시하고, `NEW` 테마만 ID 내림차순으로 휴대폰 목업에서 5초마다 자동 전환합니다. 새 테마 ID는 기존보다 큰 값으로 지정해야 최신 테마가 먼저 표시됩니다.
- `docs/`에는 정렬 규칙과 설정 안내를, `tools/`에는 CSS 정렬용 Prettier 플러그인을 둡니다.
- `.prettierrc.json`과 `.vscode/`는 저장 시 정렬을 설정합니다. 설치된 개발 도구 버전은 `package-lock.json`에 기록됩니다.

## 개발 문서

- [Prettier 설정](docs/PRETTIER-SETUP.md)
- [HTML 정렬 규칙](docs/HTML-FORMATTING.md)
- [CSS 정렬 규칙](docs/CSS-FORMATTING.md)
- [JavaScript 정렬 규칙](docs/JS-FORMATTING.md)

## 토스페이먼츠 결제 설정

- 로컬: 먼저 기존 3000번 미리보기 서버를 종료하고 저장소 루트에서 `node tools/serve.cjs`로 다시 시작하세요. 이 서버는 Worker 설정을 브라우저에 제공하지 않습니다. [worker/.dev.vars.example](worker/.dev.vars.example)을 `worker/.dev.vars`에 복사하고 [토스페이먼츠 주문서형](https://docs.tosspayments.com/guides/v2/payment-widget/integration) **테스트** 클라이언트 키와 시크릿 키를 넣습니다. 별도 터미널에서 `npx wrangler dev --config worker/wrangler.toml`을 실행한 뒤 포트 3000의 테마 미리보기에서 확인합니다. Worker 기본 포트는 8787입니다.
- 운영: Worker에 `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY`를 등록하고 `worker/wrangler.toml`로 배포합니다. [preview.html](preview.html)의 `payment-api-url` 메타 값에 실제 Worker HTTPS 주소를 넣고, Worker의 `ALLOWED_ORIGINS`에 사이트의 오리진을 포함하세요. 시크릿 키는 Worker에만 저장합니다.
- 토스 결제 어드민의 위젯 키는 결제수단 `DEFAULT`, 약관 `AGREEMENT`를 사용합니다. 다른 키를 쓰는 상점은 [slides.js](assets/js/slides.js)의 위젯 설정을 변경하세요.
- 주문은 Worker의 Durable Object에 저장됩니다. 가상계좌는 입금 후 같은 브라우저 탭에서 ‘다시 확인’을 눌러야 편집을 시작할 수 있습니다. 초대장 저장과 공유는 기존의 브라우저 방식이며, 링크 발급 자체는 서버에서 결제 여부를 검증하지 않습니다.
