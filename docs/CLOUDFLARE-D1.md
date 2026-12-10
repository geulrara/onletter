# Cloudflare Worker + D1 배포

## 1. D1 생성

```powershell
npx wrangler d1 create onletter
```

반환된 `database_id`를 `worker/wrangler.toml`의 `REPLACE_WITH_ONLETTER_D1_DATABASE_ID`에 입력합니다.

## 2. 스키마 적용

```powershell
npx wrangler d1 execute onletter --remote --file worker/schema.sql --config worker/wrangler.toml
```

로컬 테스트는 `--local`을 사용합니다.

## 3. 초기 관리자 비밀번호 등록

```powershell
npx wrangler secret put ADMIN_INITIAL_PASSWORD --config worker/wrangler.toml
```

초기 아이디는 `ADMIN_LOGIN_ID` 값인 `geulrara`입니다. 첫 로그인 시 관리자 레코드가 D1에 생성됩니다.

## 4. Worker 배포

```powershell
npx wrangler deploy --config worker/wrangler.toml
```

배포 후 `index.html`, `account/index.html`, `admin/login.html`의 `payment-api-url`을 실제 Worker 주소로 맞춥니다.

## URL 규칙

```text
https://<worker-domain>/user/wedding/2026-12-09_04-33/?id=<invitation-id>
```

Worker가 날짜 경로로 D1을 조회하여 초대장 HTML을 직접 반환합니다. GitHub Pages는 메인·미리보기·관리자 정적 화면을 제공하고, 계정·초대장·주문 데이터는 Worker와 D1이 담당합니다.
