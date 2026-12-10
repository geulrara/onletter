# 사용자 초대장 생성 경로

초대장이 서버에서 발행될 때 아래 규칙을 사용합니다.

```text
user/{wedding|birthday|gathering}/YYYY-MM-DD_HH-mm/index.html
```

각 발행 페이지는 `index.html` 안에 해당 초대장 데이터와 테마 CSS/JS를 포함하는 정적 배포 단위가 됩니다.
