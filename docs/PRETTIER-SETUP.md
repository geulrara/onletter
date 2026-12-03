# Prettier 설정

## 설정 파일 재사용

프로젝트의 루트에 다음 파일을 같은 경로로 복사합니다. 기존 설정이 있으면 정렬 규칙, 언어별 저장 설정, 확장 추천 항목을 병합합니다.

- [Prettier 정렬 규칙](../.prettierrc.json)
- [VS Code 저장 설정](../.vscode/settings.json)
- [VS Code 확장 추천](../.vscode/extensions.json)

VS Code에서 프로젝트 폴더를 열고 Prettier 확장이 활성화되어 있으면 HTML, CSS, JavaScript 파일을 저장할 때 정렬이 적용됩니다. 터미널에서 검사하려면 프로젝트 루트에서 다음 명령을 실행합니다.

```sh
npx prettier --check "**/*.{html,css,js}"
```

세 언어에 공백 2칸, LF, 120자 줄바꿈 기준을 적용합니다. HTML은 인라인 공백을 고려하고, JavaScript는 큰따옴표, 문장 끝 세미콜론, 여러 줄 목록의 후행 쉼표를 사용합니다.

CSS 단일 선택자 규칙의 한 줄 배치와 주석 앞에만 빈 줄을 두는 규칙은 Prettier 기본 옵션으로 지정할 수 없습니다. 해당 규칙과 중복 선언 병합, 공통 스타일 추출은 각 정렬 문서를 참고해 편집할 때 적용합니다. CSS를 한 줄로 유지해야 하는 규칙에는 바로 앞에 `/* prettier-ignore */`를 붙일 수 있습니다.

정렬 규칙 참고 문서 · [HTML 정렬 규칙](HTML-FORMATTING.md) · [CSS 정렬 규칙](CSS-FORMATTING.md) · [JavaScript 정렬 규칙](JS-FORMATTING.md)
