# CSS 정렬 규칙

## 다른 프로젝트에서 사용할 프롬프트

```text
프로젝트의 CSS를 아래 기준으로 정리해줘.

- 공백 2칸으로 들여쓰고, 태그·ID·클래스·속성·가상 선택자 등 모든 선택자에 같은 한 줄 배치 기준을 적용해줘.
- 동일한 선언을 공유하는 선택자는 하나의 규칙으로 병합하고, 선택자 사이에 쉼표와 공백을 넣어 선언까지 한 줄에 배치해줘.
- 내부 주석이나 긴 값이 필요한 블록도 선택자 목록은 한 줄에 배치해줘. 선언과 주석은 공백 두 칸을 들여 별도 줄에 두고, 120자 안에 들어오는 값은 속성과 같은 줄에 써줘. 줄이 이어지는 값은 공백 두 칸을 더 들여쓰고 닫는 중괄호는 시작 줄의 깊이에 맞춰줘.
- 두 곳 이상에서 같은 역할로 사용하는 규칙은 공통 스타일 파일에 모아줘. 온레터에서는 assets/css/common/common.css를 사용해줘.
- 같은 선택자에 대한 규칙은 조건과 적용 순서가 같고 병합 후 계산된 스타일이 유지될 때 합쳐줘. 미디어 쿼리, 레이어, 상태, 선택자 우선순위가 다르면 각각 유지해줘.
- 속성은 레이아웃과 위치, 크기와 여백, 글꼴, 시각 효과 순으로 읽기 쉽게 배치해줘. 축약 속성과 개별 속성이 겹치거나 대체 값이 반복되면 선언 순서를 유지하고 각각 별도 줄에 배치해줘.
- URL로 시작하는 값은 주소와 위치·크기 값을 같은 줄에 유지해줘.
- 기본 스타일, 공통 요소, 페이지나 컴포넌트, 상태와 반응형 규칙이 구분되도록 구성해줘. 섹션을 설명하는 주석 앞에만 빈 줄 하나를 넣어줘.
- 병합한 규칙이 기본·반응형 화면과 hover, focus 같은 상태에서도 기존과 같은 결과를 내는지 확인해줘.
```

## 정렬 예시

```css
body { margin: 0; }
.card { display: grid; gap: 8px; }
#toast { position: fixed; inset: auto 16px 16px; }
.logo { background: url("../assets/img/logo_symbol.png") center/cover; }

/* 공통 버튼 포커스 */
.primary:focus-visible, .outline:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

/* 네비게이션 */
nav { display: flex; gap: 38px; font-size: 14px; }
nav a:hover { color: #7b925b; }
```

사용자 정의 속성, 문자열의 줄 연속, 주석을 포함한 값은 의미를 보존하기 위해 한 줄로 접지 않습니다.

함께 참고할 문서 · [Prettier 설정 재사용](PRETTIER-SETUP.md) · [HTML 정렬 규칙](HTML-FORMATTING.md) · [JavaScript 정렬 규칙](JS-FORMATTING.md)
