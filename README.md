# EV 공작소 — 테슬라를 위한 3D 프린팅 · DIY 액세서리

**사이트: https://azure93.github.io**

[![EVG 오버레이 한눈에 보기](images/guides/overlay-at-a-glance.jpg)](https://azure93.github.io/evg-overlay)

| | 무엇인가요 | 바로가기 |
|---|---|---|
| 📱 **EVG 오버레이** (무료 안드로이드 앱) | 테슬라 S3XY Commander에 블루투스로 연결해 속도 · FSD · 배터리 · 공기압을 티맵 · 네이버 지도 · 카카오맵 위에 작은 계기판으로 띄웁니다. 과속카메라 앞 Autopilot · FSD 자동 감속, 프랭크 모드, 목적지 연동, 가상 주행 사운드 | [소개](https://azure93.github.io/evg-overlay) · [설명서](https://azure93.github.io/#/guide/evg-overlay-usage) · [최신 APK 받기](https://github.com/azure93/azure93.github.io/releases/latest/download/EVG-Overlay.apk) |
| 📲 **LineageOS 삼성폰 설정 키트** (무료) | 갤럭시 공기계를 테슬라 차량용 내비 폰으로. setup.bat 하나로 루팅(Magisk) · 앱 설치 · 충전기 꽂으면 자동 켜짐 · 40초 부팅 (S10e 기준) · 차량용 매크로 | [소개](https://azure93.github.io/lineageos-setupkit) · [설명서](https://azure93.github.io/#/guide/lineageos-setupkit) |
| 🕹️ **EVG SHIFTER** | S3XY Commander용 스토크(레버)형 3방향 버튼 (완제품 · DIY 키트) | [상품 보기](https://azure93.github.io/#/product/evg-shifter) |

내려받을 파일은 [Releases](https://github.com/azure93/azure93.github.io/releases)에 있습니다. 문의: https://azure93.github.io/#/contact

> Enhance S3XY Commander 호환 제품이며, Tesla 및 Enhance와는 관계가 없습니다.

---

## 사이트 운영 메모 (주문 사이트 구조)


서버 없이 동작하는 소규모 주문 사이트입니다.

- 상품 목록 / 상세(옵션·추가금·옵션별 사진) / 장바구니
- 주문서 → **구글폼으로 전송** (구글 시트에 자동 기록, 이메일 알림)
- 주문 완료 화면에 **무통장 입금 계좌** 안내
- 이름+연락처로 **주문 처리상태·송장 조회** (Apps Script)

## 파일 구성

| 파일 | 역할 |
|---|---|
| `index.html`, `style.css`, `app.js` | 화면과 기능 (보통 수정 불필요) |
| `config.js` | 사이트 이름, 배송비, 계좌, 구글폼·조회 주소 |
| `products.js` | 상품 추가/수정 |
| `order-lookup.gs` | 주문 조회용 Apps Script (깃허브에 안 올려도 됨) |
| `images/` | 상품 사진, 로고, favicon |

---

## 1. 구글폼 만들기 (주문 접수)

1. https://forms.google.com 에서 새 폼을 만들고 질문을 **아래 제목 그대로** 추가
   - 주문번호 (단답형)
   - 이름 (단답형)
   - 연락처 (단답형)
   - 주소 (단답형)
   - 카페 닉네임 (단답형) ← `config.js` 의 `extraField` 를 안 쓰면 생략
   - 요청사항 (장문형)
   - 주문내역 (장문형)
   - 총 결제금액 (단답형)
   > 질문을 "필수"로 설정하지 마세요. (빈 값이면 전송이 거부됨)
2. 설정 → 응답: **로그인 필요 / 응답 1회 제한 끄기** (손님은 로그인하지 않음)
3. 오른쪽 위 `⋮` → **미리 채워진 링크 가져오기** → 각 칸에 a, b, c … 처럼 입력 → **링크 가져오기 → 링크 복사**
4. 복사된 주소 예시
   `https://docs.google.com/forms/d/e/1FAIpQ...XYZ/viewform?usp=pp_url&entry.111=a&entry.222=b ...`
5. `config.js` 수정
   - `form.action` : `viewform` 을 `formResponse` 로 바꾼 주소 (`?` 뒤는 지움)
     `https://docs.google.com/forms/d/e/1FAIpQ...XYZ/formResponse`
   - `form.entries` : 입력한 글자(a, b, c…) 순서대로 `entry.숫자` 를 맞춰 넣기
6. 응답 탭 → `⋮` → **새 응답에 대한 이메일 알림 받기**
7. 응답 탭 → **스프레드시트에 연결** (4번 조회 기능에 필요)

## 2. GitHub Pages 에 올리기 (github.com/azure93)

1. github.com 로그인 → 오른쪽 위 `+` → **New repository**
   - 이름 예: `myshop` / **Public** / Create
2. 저장소 화면에서 **Add file → Upload files** → 이 폴더의 파일과 `images` 폴더를 드래그 → **Commit changes**
3. **Settings → Pages** → Source: `Deploy from a branch`, Branch: `main` / `/(root)` → Save
4. 1~2분 후 접속: `https://azure93.github.io/myshop/`

> 저장소 이름을 `azure93.github.io` 로 만들면 주소가 `https://azure93.github.io/` 가 됩니다.

git 을 쓴다면:
```bash
cd myshop
git init
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/azure93/myshop.git
git push -u origin main
```

## 3. 상품 등록

`products.js` 에서 `{ ... }` 블록 하나를 복사해 붙이고 값만 바꿉니다.

- `id` : 영문/숫자/하이픈, 겹치면 안 됨 (주소에 쓰임 `#/product/id`)
- `price` : 기본 가격, 옵션 선택지의 `add` 는 추가금
- `images` : `["images/a-1.jpg", "images/a-2.jpg"]` (첫 장이 대표 사진)
- 옵션 선택지에 `image` 를 넣으면 사진 카드로 표시되고, 선택 시 큰 사진이 바뀜
- `notice` : 구매 전 확인 문구 (노란 박스)
- `details` : 상세 정보 목록, `descImages` : 상세 하단 긴 이미지
- `videos` : 동영상 목록 — 유튜브 주소(일반·쇼츠) 또는 저장소에 올린 `.mp4` 파일
  예) `videos: ["https://youtu.be/영상ID", { src: "videos/shifter.mp4", title: "사용 모습", vertical: true }]`
  (`title` 은 영상 아래 설명, `vertical: true` 는 세로 영상. 쇼츠 주소는 자동으로 세로). mp4 는 GitHub 파일 한도 때문에 20MB 이하 권장
- `soldOut: true` : 상품 품절 (선택지에 넣으면 그 선택지만 품절)

사진 규칙: 파일명은 영문 소문자·숫자·하이픈, `.jpg`/`.png` (아이폰 `.heic` 불가), 1MB 이하 권장.
파일명은 **대소문자까지 정확히** 일치해야 합니다.

## 4. 주문 진행상태 조회 · 관리자 주문 관리

진행 단계: **주문 접수 → 주문확인 → 입금확인 → 택배발송** (그 밖에 `주문 취소`)

### 처음 한 번 설정
1. 1-7에서 연결한 응답 시트를 엽니다. (관리용 열 `처리상태`, `택배사`, `송장번호`, `관리메모`, `상태변경일시` 는 관리자 화면에서 처음 저장할 때 자동으로 생깁니다)
2. 시트 메뉴 **확장 프로그램 → Apps Script** → 기본 코드 지우고 `order-lookup.gs` 전체 붙여넣기
3. 코드 위쪽 `var ADMIN_PASSWORD = "";` 따옴표 안에 **관리자 비밀번호(8자 이상)** 입력 → 저장
   - 비밀번호는 Apps Script 에만 적고, GitHub 의 `order-lookup.gs` 에는 절대 적지 마세요 (공개 저장소)
4. **배포 → 새 배포 → 유형: 웹 앱** / 실행 계정: **나** / 액세스: **모든 사용자** → 배포 → 권한 승인
   (경고가 뜨면 "고급 → (안전하지 않음)으로 이동")
5. 나온 웹 앱 URL(`.../exec`)을 `config.js` 의 `lookupUrl` 에 넣고 깃허브에 다시 올리기

### 고객: 주문 진행상태 조회
- 상단 **주문내역** 메뉴 → 주문할 때 넣은 **이름 + 연락처** → 조회
- 단계 막대와 처리상태, 택배사·송장번호(발송 후)와 배송 조회 버튼이 보입니다. 주소·연락처는 보이지 않고 이름은 가려집니다.

### 운영자: 주문 관리 화면
- 주소: `https://azure93.github.io/#/admin` (메뉴에는 없음) → 관리자 비밀번호로 로그인
- 상태별 탭(전체/주문 접수/주문확인/입금확인/택배발송/주문 취소)과 이름·연락처·주문번호 검색
- 주문마다 처리상태 선택, 택배사·송장번호·관리메모(고객에게 안 보임) 입력 → **저장**
  - **→ 다음 단계** 버튼을 누르면 한 번에 다음 상태로 바뀌어 저장됩니다
- 저장하면 시트에 바로 기록되고, 고객 조회에도 바로 반영됩니다. 시트에서 직접 고쳐도 됩니다.
- `주문 취소` 로 바꾼 주문은 재고 계산에서 빠집니다.
- 브라우저 탭을 닫으면 로그아웃됩니다.

### 운영자: 방문 · 다운로드 통계
- 관리자 화면 위쪽 **방문 · 다운로드 통계** 탭
- 오늘 / 최근 7일 / 최근 30일 방문자 수와 조회수, 일별 방문자 막대, 많이 본 페이지, 들어온 곳(네이버 카페 등), PC/모바일
- 사이트에서 APK·펌웨어 파일 내려받기와 웹 펌웨어 설치 버튼을 누른 횟수
- GitHub 릴리스별 실제 다운로드 수 (앱의 '새 버전 확인'으로 받은 것 포함)
- 기록은 응답 시트의 **방문기록** 시트에 쌓입니다 (개인정보 없음: 브라우저 임의 ID, 페이지, 들어온 사이트 도메인, PC/모바일). 관리자로 로그인한 브라우저는 기록하지 않습니다. 끄려면 `config.js` 에 `trackVisits: false`

### 운영자: 앱 사용 통계 (EVG 오버레이)
- 관리자 화면 위쪽 **앱 사용 통계** 탭: 사용자 수, 함께 쓰는 내비, 켜 둔 기능, 사용 시간, 앱 버전 (동의한 사용자만)
- 기록은 주문 시트가 아니라 내 드라이브의 **EVG 오버레이 앱 사용 통계** 스프레드시트에 쌓입니다. 앱이 처음 보낼 때 자동으로 만들어집니다 (주소는 스크립트 속성 `APP_STATS_ID`).
- 1년 지난 기록은 자동 삭제되고, 사용자가 앱에서 동의를 끄면 그 사용자의 기록도 삭제됩니다. 공유 설정은 바꾸지 마세요.
- 모으는 항목을 바꾸면 앱의 동의 화면과 `config.js` 의 `privacyPolicy` 도 같이 고쳐야 합니다.

코드를 고친 뒤에는 **배포 → 배포 관리 → 연필 → 버전: 새 버전 → 배포** 해야 반영됩니다. (웹 앱 주소는 그대로)

## 5. 수정했는데 화면이 안 바뀔 때

`index.html` 의 `?v=1` 을 `?v=2` 처럼 올려서 다시 커밋하세요. (브라우저 캐시 무효화)

## 주의

- 계좌번호는 주문 완료 화면에 공개됩니다.
- 정적 사이트라 재고·입금 확인은 시트에서 직접 관리합니다.
- 주문 전송은 구글폼에 no-cors 로 보내므로, 폼 설정이 잘못돼도 사이트에서는 성공으로 보입니다.
  설정 후 **반드시 테스트 주문을 1건 넣고 시트에 들어오는지 확인**하세요.
- 사업자로 판매하는 경우 통신판매업 신고, 사업자 정보 표시 등 관련 법규를 확인하세요.

## 6. 펌웨어 새 버전 올리기 (EVG-SHIFTER)

설명서 메뉴의 'EVG-SHIFTER 펌웨어 설치 · 업데이트' 페이지가 쓰는 파일은 `firmware/EVG-SHIFTER/` 에 있습니다.

1. PlatformIO 로 빌드 (Build)
2. `EVG-SHIFTER\.pio\build\esp32c3\` 의 아래 3개 파일을 `firmware/EVG-SHIFTER/` 에 덮어쓰기
   - `bootloader.bin`, `partitions.bin`, `firmware.bin`
   - `boot_app0.bin` 과 `manifest.json` 은 그대로 둡니다 (파티션 구성을 바꾼 경우만 manifest 확인)
3. `manifest.json` 의 `version` 을 새 날짜로 변경 (예: `"2026.12.15"`)
4. `guides.js` 의 `s3xy-shifter-bridge-firmware` 설명서에서 `flasher` 값 변경
   - `build`: 빌드 날짜·시간, `downloadName`: 받을 파일 이름, `size`: 파일 크기
   - `sha256`: PowerShell 에서 `Get-FileHash firmware.bin` 으로 확인한 값 (소문자로)
   - 마지막 단계의 '펌웨어 빌드 날짜' 문구(예: `Dec 1 2026 18:40:52`)도 새 값으로
5. `EVG-SHIFTER_flasher.zip`(Windows 설치 파일)은 저장소가 아니라 **GitHub Releases**에 올립니다 (태그 예: `evg-shifter-2026.12.15`, 'Release label'은 None — APK 릴리스가 Latest 유지). 설명서의 zip 링크 태그도 새 태그로 바꿉니다. zip 안의 `EVG-SHIFTER_flasher\` 폴더에도 같은 3개 `.bin` 을 덮어쓰고, `HOWTO.txt` 의 '들어 있는 펌웨어 빌드' 줄과 설명서 '방법 3' 안내의 빌드 날짜를 바꿉니다
   - zip 안 구성: `flash.bat`, `esptool.exe`, `HOWTO.txt`, `bootloader.bin`, `partitions.bin`, `boot_app0.bin`, `firmware.bin`
   - `flash.bat` 은 0x0 / 0x8000 / 0xe000(boot_app0) / 0x10000 에 기록하고 설정(NVS)은 건드리지 않습니다
6. `index.html` 의 `?v=숫자` 를 하나 올리고 커밋·push

웹 설치(USB)는 [ESP Web Tools](https://github.com/esphome/esp-web-tools) 를 사용하며, PC 의 Chrome·Edge 에서 https 주소로 열어야 동작합니다.

## 7. 재고 관리 (stock.js)

- `stock.js` 에 상품별 재고 수량(`qty`)과 기준 시각(`since`, 한국 시간)을 적습니다. 처음 값은 두 상품 모두 10개입니다.
- 기준 시각 이후 들어온 주문 수량만큼 자동으로 빠지고, 0이 되면 목록·상품 화면에 **품절**과 안내 문구(`STOCK_MESSAGE`)가 나오며 주문할 수 없습니다.
- 수량 선택, 장바구니, 주문서 제출 직전에 남은 수량을 넘지 않는지 확인합니다.
- **모든 방문자에게 같은 재고**를 보이려면 `order-lookup.gs` 를 구글폼 응답 시트의 Apps Script에 붙여 넣고 웹 앱으로 배포한 뒤, 주소를 `config.js` 의 `lookupUrl` 에 넣으세요. 시트의 '주문내역'을 세어 차감하며, '처리상태'에 '취소'가 들어간 주문은 빼고 셉니다.
- `lookupUrl` 이 비어 있으면 **이 브라우저에서 넣은 주문만** 빠집니다 (테스트용).
- 재고를 채울 때: `qty` 를 새 수량으로, `since` 를 지금 시각으로 바꾸고 `index.html` 의 `?v=` 숫자를 올린 뒤 커밋·푸시합니다.
- 상품 이름(`products.js` 의 `name`)으로 주문을 세므로, 판매 중에 상품 이름을 바꾸면 그 전 주문은 세지 않습니다.

## 8. 앱(APK) 배포

- EVG 오버레이 APK는 GitHub Releases(태그 `v1.1` 등)에 `EVG-Overlay.apk` 이름으로 올리고 'Latest'로 둡니다.
- 설명서의 다운로드 버튼은 `releases/latest/download/EVG-Overlay.apk` 고정 주소라, 새 버전도 같은 파일 이름으로 올리면 링크를 고칠 필요가 없습니다.
- 펌웨어 릴리스는 'Latest'로 표시하지 않습니다 (APK 고정 링크가 바뀌지 않게).
