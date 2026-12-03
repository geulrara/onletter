# JavaScript 정렬 규칙

## 다른 프로젝트에서 사용할 프롬프트

```text
프로젝트의 JavaScript를 아래 기준으로 정리해줘.

- 공백 2칸으로 들여쓰고, 한 줄에는 하나의 선언이나 실행문을 작성해줘. 함수와 클래스 본문은 중괄호 안에서 줄을 나눠줘.
- DOM을 참조할 때 클래스나 ID 선택자 하나를 기준으로 한 줄에 하나의 조회 또는 매핑을 작성해줘. 여러 선택자를 관리하는 목록은 항목별로 줄을 나눠줘.
- 같은 동작이 두 곳 이상에서 반복되고 입력, 실행 시점, 부작용이 같다면 기존 공통 함수로 합쳐줘. 초기화 순서와 이벤트 등록 횟수는 유지해줘.
- 두 곳 이상에 적용되는 시각 스타일은 공통 CSS로 옮겨줘. 온레터에서는 _assets/css/style.css에 선언하고 JS는 classList나 상태 속성으로 적용해줘.
- 상수와 필요한 DOM 참조, 관련 동작, 초기화 순서가 읽히도록 배치해줘. 초깃값을 다시 할당하지 않는 변수에는 const를 사용해줘.
- 기능 단위를 설명하는 주석 앞에만 빈 줄 하나를 넣어줘. 주석에는 코드만으로 드러나지 않는 조건이나 이유를 적어줘.
- 정리 후 기존 클릭·키보드 동작, 초기화 순서, 상태 전환과 저장 데이터가 유지되는지 확인해줘.
```

## 정렬 예시

```js
const modal = document.getElementById("modal");
const closeButton = document.querySelector(".close");

// 기본 다이얼로그의 포커스 복원을 사용합니다.
closeButton.addEventListener("click", () => {
  modal.close();
});
```

동작에 필요한 애니메이션 값처럼 실행 중 계산되는 값은 동작을 담당하는 JS에 둡니다. 온레터의 저장 시 Prettier 설정은 HTML에 적용되므로, JavaScript는 이 문서를 기준으로 검토합니다.

함께 참고할 문서 · [HTML 정렬 규칙](HTML-FORMATTING.md) · [CSS 정렬 규칙](CSS-FORMATTING.md)
