# Prettier 설정

## 설정 파일 재사용

다른 프로젝트의 루트에 다음 파일을 같은 경로로 복사합니다. 기존 설정이 있으면 HTML 규칙과 확장 추천 항목을 병합합니다.

- [Prettier 정렬 규칙](../.prettierrc.json)
- [VS Code 저장 설정](../.vscode/settings.json)
- [VS Code 확장 추천](../.vscode/extensions.json)

VS Code에서 프로젝트 폴더를 열고 Prettier 확장이 활성화되어 있으면 `.html` 파일을 저장할 때 정렬이 적용됩니다. 터미널에서 검사하려면 프로젝트 루트에서 다음 명령을 실행합니다.

```sh
npx prettier --check "**/*.html"
```

Prettier는 120자를 줄바꿈 기준으로 사용합니다. 인라인 요소 사이의 공백을 보존해야 하는 마크업에서는 태그가 기준과 다르게 줄바꿈될 수 있습니다.

온레터의 저장 시 Prettier 설정은 HTML에 적용됩니다. CSS와 JavaScript는 각 정렬 문서의 규칙을 참고합니다.

함께 참고할 문서 · [HTML 정렬 규칙](HTML-FORMATTING.md) · [CSS 정렬 규칙](CSS-FORMATTING.md) · [JavaScript 정렬 규칙](JS-FORMATTING.md)
