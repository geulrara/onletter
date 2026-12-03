# Prettier 설정

## 설정 파일 재사용

프로젝트의 루트에 다음 파일을 같은 경로로 복사합니다. 기존 설정이 있으면 정렬 규칙, 언어별 저장 설정, 확장 추천 항목을 병합합니다.

- [Prettier 정렬 규칙](../.prettierrc.json)
- [VS Code 저장 설정](../.vscode/settings.json)
- [VS Code 확장 추천](../.vscode/extensions.json)

CSS 한 줄 정렬을 재사용하려면 [CSS 플러그인](../tools/prettier-css.cjs)도 같은 경로에 두고, [패키지 설정](../package.json)의 Prettier 개발 의존성을 추가합니다. 온레터를 새로 받았을 때는 프로젝트 루트에서 `npm ci`로 해당 버전을 설치합니다.

VS Code에서 프로젝트 폴더를 열고 Prettier 확장이 활성화되어 있으면 HTML, CSS, JavaScript 파일을 저장할 때 정렬이 적용됩니다. 각 언어의 기본 포매터는 작업 영역에서 개별 지정합니다. CSS는 파일 전체를 정렬해 사용자 설정에 다른 CSS 포매터가 있어도 이 프로젝트의 한 줄 규칙을 적용합니다.

터미널에서 정렬을 검사하려면 프로젝트 루트에서 다음 명령을 실행합니다.

```sh
npx prettier --check "**/*.{html,css,js}"
```

세 언어에 공백 2칸, LF, 120자 줄바꿈 기준을 적용합니다. HTML은 인라인 공백을 고려하고, JavaScript는 큰따옴표, 문장 끝 세미콜론, 여러 줄 목록의 후행 쉼표를 사용합니다.

CSS 플러그인은 태그·ID·클래스 등 모든 선택자에 같은 한 줄 배치 기준을 적용합니다. 내부 주석, 긴 값, 순서가 중요한 대체 값이나 축약·개별 선언이 있으면 본문을 여러 줄로 유지합니다. 일반 속성 값은 120자 안에 들어오면 속성과 같은 줄에 두며, URL로 시작하는 값은 주소와 위치·크기 값을 같은 줄에 둡니다. 중복 선언 병합과 공통 스타일 추출은 캐스케이드를 확인하면서 편집 시 적용합니다.

정렬 규칙 참고 문서 · [HTML 정렬 규칙](HTML-FORMATTING.md) · [CSS 정렬 규칙](CSS-FORMATTING.md) · [JavaScript 정렬 규칙](JS-FORMATTING.md)
