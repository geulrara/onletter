# HTML 정렬 규칙

## 다른 프로젝트에서 사용할 프롬프트

```text
프로젝트의 모든 HTML 파일을 찾아 마크업을 정리해줘.

- 공백 2칸으로 들여쓰고, 형제 요소는 같은 깊이에 배치해줘.
- 중첩된 요소의 시작 태그와 닫는 태그를 각각 별도 줄에 배치해줘. 짧은 텍스트만 담긴 요소나 빈 요소는 한 줄로 유지해도 돼.
- 닫는 태그는 </div>처럼 한 줄로 써줘. 시작 태그의 속성이 여러 줄이면 마지막 속성 뒤에 >를 붙여줘.
- 줄 길이는 120자를 기준으로 하고 줄 끝은 LF로 통일해줘.
- 기존 태그 구조, 속성 값, 문구, 링크를 유지해줘. 텍스트와 인라인 요소 사이의 공백은 화면에 표시되는 결과에 영향을 줄 수 있으니 보존해줘.
- 여러 줄로 나눈 속성은 한 줄에 하나씩 배치하고, 레이아웃이나 ARIA 참조에 쓰이는 id와 class는 유지해줘.
- 같은 요소 안에서 중복 class 이름은 한 번만 쓰고, 반복되는 스타일은 CSS로, 공통 동작은 외부 JS로 관리해줘.
- 빈 줄은 큰 구성 단위를 설명하는 주석 앞에만 넣고, 주석은 구조만으로 목적이 드러나지 않을 때 사용해줘.
- pre, textarea, 그리고 공백 보존 스타일이 적용된 영역의 텍스트와 줄바꿈을 유지해줘.
- span, img 등 inline-style 태그는 한 줄로 유지해줘.
- 루트의 .prettierrc.json에 HTML 규칙을 추가해줘. VS Code에서 HTML 저장 시 Prettier가 실행되도록 .vscode/settings.json에 HTML 전용 설정을 추가하고, 확장 추천에 esbenp.prettier-vscode를 포함해줘. 기존 설정 파일이 있으면 필요한 항목만 병합해줘.
- 설정 적용 후 HTML 파일을 정렬하고, 태그 구조와 내용 및 인라인 공백이 유지되는지 확인해줘.
```

## 정렬 예시

```html
<section class="themes" aria-labelledby="themes-title">
  <h2 id="themes-title">초대장 테마</h2>
  <p>마음에 드는 <strong>테마</strong>를 골라보세요.</p>
  <div class="theme-grid" id="theme-cards">
      <img src="주소" width="가로" height="세로" alt="설명"><span>모던</span><span>심플</span><span>세련</span>
  </div>
</section>
```

중첩된 요소는 공백 두 칸을 들여씁니다. 짧은 요소는 한 줄로 두고, 인라인 태그 앞뒤의 공백은 문장에 맞게 유지합니다.

함께 참고할 문서 · [Prettier 설정 재사용](PRETTIER-SETUP.md) · [CSS 정렬 규칙](CSS-FORMATTING.md) · [JavaScript 정렬 규칙](JS-FORMATTING.md)
