# 네이버 지도 연동 가이드

온레터의 **주소 검색 → 주소 선택 → 지도 중심과 마커 갱신** 흐름을 다른 웹 프로젝트에서도 구현할 수 있도록 정리한 문서입니다. 정적 사이트와 Cloudflare Worker를 예로 들지만, Geocoding 프록시는 다른 서버나 서버리스 함수로 대체할 수 있습니다.

## 1. 어떤 API가 필요한가

| 기능 | API | 실행 위치 | 인증 |
| --- | --- | --- | --- |
| 도로명·지번 주소 검색, 위도·경도 조회 | Geocoding REST API | 서버 또는 Worker | 같은 Maps 앱의 Client ID와 Client Secret |
| 확대·이동 가능한 지도와 마커 | Dynamic Map / NAVER Maps JavaScript API v3 | 브라우저 | 공개 Client ID와 콘솔에 등록된 웹 서비스 URL |
| 이미지로 된 지도 | Static Map | 용도에 따라 서버 또는 지원되는 브라우저 방식 | 별도 API 설정과 인증 필요 |

**Geocoding이 성공해도 Dynamic Map 인증이 성공한 것은 아닙니다.** 전자는 주소를 좌표로 바꾸고, 후자는 그 좌표 주변의 지도 타일을 렌더링합니다. 온레터 지도는 Static Map 이미지를 사용하지 않습니다.

## 2. 네이버 클라우드 콘솔 설정

1. **Services → Application Services → Maps → Application**에서 앱을 만들거나 기존 앱을 엽니다.
2. 주소 검색을 쓸 경우 **Geocoding**, 웹에서 지도를 표시할 경우 **Dynamic Map**을 선택합니다.
3. **웹 서비스 URL**에 실제 페이지가 열리는 주소를 등록합니다. 온레터는 공개 `https://geulrara.github.io`와 로컬 `http://127.0.0.1:3000`을 사용합니다. 다른 배포 도메인, 포트, `localhost` 별칭을 사용한다면 해당 주소에서도 별도로 확인합니다.
4. 앱의 Client ID를 브라우저 SDK와 서버 설정에 사용합니다. **Client Secret은 서버 비밀 설정에만** 저장합니다. 브라우저 코드, HTML, Git 저장소, 명령 출력에 넣지 않습니다.

온레터 공개 Client ID는 `38n9ovpy7t`입니다. **다른 프로젝트에서는 해당 프로젝트의 앱에서 발급한 ID와 같은 앱의 Secret으로 교체**합니다.

## 3. Geocoding 서버 구현

브라우저는 사이트가 관리하는 `GET /geocode?query=주소`만 호출합니다. 서버가 다음 네이버 공식 엔드포인트를 호출합니다.

```js
const endpoint = new URL("https://maps.apigw.ntruss.com/map-geocode/v2/geocode");
endpoint.searchParams.set("query", query.trim());
const response = await fetch(endpoint, {
  headers: {
    Accept: "application/json",
    "x-ncp-apigw-api-key-id": env.NAVER_MAP_CLIENT_ID,
    "x-ncp-apigw-api-key": env.NAVER_MAP_CLIENT_SECRET,
  },
  signal: AbortSignal.timeout(4000),
});
```

위 코드는 서버의 외부 호출 부분만 보여줍니다. 실제 핸들러에서는 빈 검색어·길이 제한, HTTP 오류, 타임아웃, JSON 형식 오류를 처리합니다. 성공 시 화면에 필요한 `roadAddress`, `jibunAddress`, `x`, `y`만 반환하면 됩니다. 결과가 없을 때는 오류와 구분해 `200`과 빈 배열을 반환합니다.

- 온레터 서버 구현: [Worker 요청 처리](../worker/index.js), [Worker 설정](../worker/wrangler.toml).
- Workers 로컬 실행: [비밀 설정 예시](../worker/.dev.vars.example)를 바탕으로 로컬 비밀을 설정합니다. 배포에서는 Cloudflare의 Secret에 `NAVER_MAP_CLIENT_SECRET`을 등록합니다.
- 사이트와 프록시가 다른 Origin이면 Worker의 `ALLOWED_ORIGINS`에 사이트 Origin을 추가하고, 성공과 오류 응답 모두 동일한 CORS 정책을 적용합니다. **CORS는 브라우저의 응답 읽기 정책이지 API 인증이나 호출량 제한이 아닙니다.** 공개 프록시의 비용과 할당량을 관리하려면 프로젝트 규모에 맞춰 요청 제한을 검토합니다.

## 4. 브라우저 구현

### 검색 결과를 지도 좌표로 변환

네이버 Geocoding 응답의 **`x`는 경도, `y`는 위도**입니다. SDK 생성자는 반대로 **`new naver.maps.LatLng(위도, 경도)`** 순서를 받습니다.

```js
const lat = Number.parseFloat(selectedAddress.y);
const lng = Number.parseFloat(selectedAddress.x);
if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
  throw new Error("검색 결과에 지도 좌표가 없습니다.");
}
const position = new naver.maps.LatLng(lat, lng);
```

결과를 선택하면 표시 주소와 좌표를 같은 상태로 저장합니다. 사용자가 입력란의 주소 텍스트만 수정하면 이전 좌표를 지우고, 검색 결과를 다시 선택하기 전에는 기존 위치를 새 주소에 표시하지 않습니다.

### 지도 SDK 로드 및 표시

공개 Client ID를 넣어 공식 SDK를 불러옵니다. `submodules=geocoder`는 브라우저에서도 Geocoding을 호출하는 경우에만 필요합니다. 서버 프록시만 사용하는 프로젝트라면 생략할 수 있습니다.

```html
<div id="map" style="width: 100%; height: 240px"></div>
<script src="https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=YOUR_CLIENT_ID"></script>
```

SDK가 준비되고 컨테이너가 실제 크기를 가진 시점에 지도를 만듭니다.

```js
const map = new naver.maps.Map(document.getElementById("map"), {
  center: position,
  zoom: 16,
  scrollWheel: false,
});
const marker = new naver.maps.Marker({ map, position });

// 같은 DOM에서 다음 주소로 이동할 때 두 값을 함께 업데이트합니다.
function updateLocation(nextLat, nextLng) {
  const next = new naver.maps.LatLng(nextLat, nextLng);
  map.setCenter(next);
  marker.setPosition(next);
}
```

온레터는 슬라이드의 DOM을 다시 그리는 구조이므로 주소가 바뀌면 새 지도와 마커를 생성합니다. 기존 컨테이너를 유지하는 다른 앱에서는 위 코드처럼 지도 인스턴스를 재사용할 수 있습니다.

### 온레터에서 주의했던 부분

- 설정은 [미리보기 HTML](../preview.html)의 `naver-map-client-id`, `naver-geocode-proxy-url` 메타 태그에 있습니다. 홈페이지에서 시작해도 지도 표시와 주소 선택이 이루어지는 페이지는 미리보기입니다.
- [브라우저 구현](../assets/js/slides.js)은 검색 시 Worker를 우선 호출하고, 프록시 사용이 불가능하면 브라우저 Geocoding을 시도합니다. 지도는 선택한 결과의 좌표를 사용합니다.
- [지도 스타일](../assets/css/pages/style.css)은 외부 래퍼와 SDK에 넘길 내부 뷰포트를 분리합니다. SDK가 내부 요소의 인라인 `position`을 바꾸어도 외부 지도 영역의 높이와 길찾기 버튼 배치는 유지됩니다.
- SDK 파일이 로드되거나 마커 DOM이 생성됐다고 해서 지도 자체가 보이는 것은 아닙니다. 온레터는 타일 이미지가 로드된 뒤 지도를 표시합니다. 이 확인은 현재 사용하는 이미지 타일에 맞춘 구현이므로, 벡터 렌더러로 바꿀 때는 해당 SDK의 준비 이벤트를 기준으로 재검증합니다.
- 인증이나 타일 로드가 실패하면 지도처럼 보이는 정적 그림을 띄우지 않습니다. 대신 상태 안내와 네이버 지도·카카오 내비·티맵 길찾기 링크를 유지합니다.

## 5. 배포 후 검증

1. **Geocoding**: `서울 중구 세종대로 110`을 검색해 프록시가 `200`을 반환하고 결과에 서울특별시청 및 `x=126.9783882`, `y=37.5666103`이 포함되는지 확인합니다.
2. **Dynamic Map**: 브라우저 개발자 도구에서 SDK의 `/v3/auth` 응답과 실제 지도 타일 요청을 확인합니다. 지도 영역이 화면에 표시되고 높이가 0이 아닌지도 확인합니다.
3. **통합 흐름**: 첫 주소와 다른 주소(예: `경기 성남시 분당구 불정로 6`)를 차례로 선택합니다. 입력란 주소, 지도 중심과 마커가 모두 바뀌는지 확인합니다. 로컬과 운영에서 각각 실행합니다.
4. **실패 흐름**: 결과 없는 검색, 네트워크 실패, 미등록 도메인을 각각 확인합니다. 오류 안내가 표시되고 이전 좌표나 가짜 이미지가 새 위치로 표시되지 않아야 합니다.

온레터 공개 검증 페이지: [디어 모먼트 — 오시는 길](https://geulrara.github.io/onletter/preview.html?theme=2). 주소 검색과 지도 타일 로딩은 별도로 확인합니다.

**온레터 실측:** 공개 페이지에서는 서울특별시청과 NAVER그린팩토리 두 주소를 선택해 지도 타일과 마커 좌표가 바뀌는 것을 확인했습니다. 로컬 웹 서비스 URL을 등록한 뒤 [로컬 미리보기](http://127.0.0.1:3000/preview.html?theme=2)에서도 서울특별시청을 검색해 Geocoding `200`, 실제 지도 타일 표시, 마커 좌표 일치를 확인했습니다.

## 6. 문제 해결

| 증상 | 확인할 곳 |
| --- | --- |
| Geocoding이 `401`이고 인증 정보 오류가 표시됨 | 서버에 설정된 ID와 Secret이 동일한 Maps 앱에서 발급됐는지, API 호스트와 인증 헤더가 올바른지 확인합니다. |
| Geocoding이 `403` 또는 `429`를 반환함 | 동일 앱의 Geocoding 선택 여부, 권한 및 사용량을 확인합니다. HTTP 결과만으로 단정하지 말고 네이버 오류 코드도 확인합니다. |
| Geocoding은 `200`이지만 지도 인증은 `401` | Dynamic Map 활성화 여부, SDK의 공개 Client ID, 실제 브라우저 주소의 웹 서비스 URL 등록 여부를 확인합니다. 서버 Secret을 브라우저로 옮기지 않습니다. |
| Worker에서 요청 성공, 브라우저에만 CORS 오류 | Worker의 허용 Origin과 응답 헤더를 확인합니다. 서버 예외가 JSON/CORS 응답 대신 플랫폼 오류 페이지로 나가지 않는지도 확인합니다. |
| 인증 성공인데 빈 지도 또는 잘못된 위치 | 타일 요청, 컨테이너 크기, 숨김 상태에서 SDK가 초기화됐는지, `x/y` 순서 및 마커 갱신 여부를 확인합니다. |
| 배포했는데 이전 화면이 보임 | 실제 배포 버전과 브라우저/CDN 캐시를 확인합니다. 온레터는 미리보기의 변경된 CSS·JS URL에 버전 쿼리를 붙입니다. |

## 공식 레퍼런스

- [네이버 클라우드 Maps 개요 — API 호스트와 서버 인증 헤더](https://api.ncloud-docs.com/docs/application-maps-overview)
- [네이버 클라우드 Geocoding — 요청과 좌표 응답](https://api.ncloud-docs.com/docs/application-maps-geocoding)
- [네이버 지도 JS API v3 — Client ID 발급 및 Dynamic Map 설정](https://navermaps.github.io/maps.js.ncp/docs/tutorial-1-Getting-Client-ID.html)
- [네이버 지도 JS API v3 — Map](https://navermaps.github.io/maps.js.ncp/docs/naver.maps.Map.html)
- [네이버 지도 JS API v3 — Marker](https://navermaps.github.io/maps.js.ncp/docs/naver.maps.Marker.html)
- [Cloudflare Workers — Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
