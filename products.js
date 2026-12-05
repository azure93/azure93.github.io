// ============================================================
//  상품 데이터
//  - 상품 추가: { ... } 블록 하나를 복사해 붙여넣고 값만 바꾸세요. (블록 사이 쉼표 주의)
//  - id: 영문/숫자/하이픈, 상품끼리 겹치면 안 됨 (guides.js 의 products 에도 이 id 를 씀)
//  - images: 첫 장이 목록 대표 이미지. 2장 이상이면 상세에 썸네일 표시
//  - options: 옵션 그룹 자유롭게 추가/삭제. add = 추가금액(빼려면 음수), image = 선택 시 큰 사진 변경
//  - 품절: 상품에 soldOut: true / 선택지에 soldOut: true
//  - 숨김: 상품에 hidden: true → 목록·상세·설명서에서 보이지 않음 (다시 보이려면 지우거나 false)
//  - oldNames: 상품 이름을 바꿨을 때 예전 이름 (재고 계산에서 예전 이름으로 들어온 주문도 셈)
//  - description, notice 안에서 \n 은 줄바꿈
//  - details 항목 앞에 ! 를 붙이면 빨간 강조 상자로 표시 (예: "!미포함: ...")
// ============================================================
window.PRODUCTS = [
  {
    id: "s3xy-shifter",
    name: "EVG SHIFTER 완제품",
    oldNames: ["S3XY SHIFTER", "EVG SHIFTER"],  // 예전 이름 (재고 계산 때 예전 주문도 세기 위함)
    subtitle: "조립·펌웨어 설치 완료 · 스토크(레버)형 3방향 입력",
    badge: "NEW",
    price: 35000,
    images: [
      "images/evg-shifter-pair.webp",
      "images/evg-shifter-input.svg",
      "images/guides/shifter-asm-00.jpg",
      "images/guides/s3xy-shifter-usage-cover.png",
      "images/guides/s3xy-shifter-settings.png"
    ],
    description:
      "S3XY Commander에 무선(BLE) 버튼으로 연결되는 3버튼 시프터입니다.\n" +
      "3D 프린터로 스토크(레버) 모양을 그대로 살려, 평평한 버튼보다 손끝에 닿는 입력 감각이 확실합니다.\n\n" +
      "레버를 왼쪽으로 밀면 한 번 누름, 오른쪽으로 밀면 두 번 누름, 아래로 누르면 길게 누름 신호가 기다림 없이 바로 Commander로 전송됩니다. " +
      "각 신호에 어떤 차량 기능을 실행할지는 S3XY 앱에서 자유롭게 지정할 수 있습니다.\n\n" +
      "Wi-Fi로 접속하는 한국어 웹 설정 화면에서 LED와 버튼 동작(길게 누르는 시간, 뗄 때 보내기 등)을 바꾸고, 펌웨어도 무선(OTA)으로 업데이트할 수 있습니다.",
    notice: "구매 전 꼭 확인해주세요.\nEnhance Ltd.의 S3XY Commander(별매)와 호환되는 제품으로, Commander가 장착된 차량에서만 사용할 수 있습니다. 이 제품은 Commander에 'S3XY 버튼'으로 등록되어 동작합니다.\n\nESP32-C3 Super Mini 보드는 정해진 수량까지만 포함해 판매합니다. 그 수량이 모두 판매된 뒤에는 ESP32-C3 Super Mini가 포함되지 않은 상태로 판매될 예정입니다.",
    details: [
      "호환: Enhance Ltd. S3XY Commander(별매)가 장착된 테슬라 — Commander의 S3XY 버튼으로 등록 (Enhance 정품 아님)",
      "입력: 레버 왼쪽 = 한 번 누름(Single click) / 오른쪽 = 두 번 누름(Double click) / 아래 = 길게 누름(Long click) 신호 (기능은 S3XY 앱에서 지정)",
      "길게 누르기: 버튼 1·2(3초) LED 켜기·끄기, 버튼 3(3.5초) 설정 모드, 버튼 3 + 버튼 1 함께(3.5초) 전체 초기화",
      "설정: Wi-Fi 'EVG-SHIFTER' 접속 → 192.168.0.1 한국어 웹 설정 화면 (장치 상태, LED·버튼 설정, 백업/복원, 로그)",
      "업데이트: 웹 설정 화면에서 OTA, 또는 설명서 페이지에서 PC로 USB 설치",
      "반응: 절전 없이 항상 대기, 연결 직후 보안 요청으로 Commander 연결·버튼 등록이 안정적, 끊긴 사이 누른 버튼도 연결되면 전송",
      "전원: 차량 USB-C 포트 (배터리 없음)",
      "숨김 기능: BRIDGE 모드(휴대폰 Wi-Fi 계기판·차량 제어) — 개발 중인 기능으로, 표시 기능이 완벽하지 않을 수 있습니다",
      "제작: 주문 후 FDM 3D 프린팅. 적층 무늬가 있을 수 있으며 사출품 같은 마감은 아닙니다",
      "구성: 조립·펌웨어 설치까지 마친 완제품 (ESP32-C3 Super Mini + 전용 PCB 20 × 34mm, 버튼 3개, 상태 LED, 3D 프린팅 케이스·레버)",
      "ESP32-C3 Super Mini: 정해진 수량까지만 포함 — 이후에는 보드가 포함되지 않은 상태로 판매 예정"
    ],
    descImages: [],
    options: [
      {
        name: "레버 색상",
        choices: [
          { label: "블랙", add: 0, image: "images/evg-shifter-black.webp" },
          { label: "레드", add: 0, image: "images/evg-shifter-red.webp" }
        ]
      }
    ]
  },

  {
    id: "evg-shifter-diy",
    name: "EVG SHIFTER DIY 키트",
    subtitle: "직접 조립 · ESP32-C3 Super Mini 미포함",
    badge: "DIY",
    price: 30000,
    images: [
      "images/evg-shifter-diy-parts.jpg",
      "images/evg-shifter-pair.webp",
      "images/evg-shifter-input.svg",
      "images/guides/s3xy-shifter-usage-cover.png"
    ],
    description:
      "S3XY Commander에 무선(BLE) 버튼으로 연결되는 3버튼 시프터입니다.\n" +
      "3D 프린터로 스토크(레버) 모양을 그대로 살려, 평평한 버튼보다 손끝에 닿는 입력 감각이 확실합니다.\n\n" +
      "레버를 왼쪽으로 밀면 한 번 누름, 오른쪽으로 밀면 두 번 누름, 아래로 누르면 길게 누름 신호가 기다림 없이 바로 Commander로 전송됩니다. " +
      "각 신호에 어떤 차량 기능을 실행할지는 S3XY 앱에서 자유롭게 지정할 수 있습니다.\n\n" +
      "Wi-Fi로 접속하는 한국어 웹 설정 화면에서 LED와 버튼 동작(길게 누르는 시간, 뗄 때 보내기 등)을 바꾸고, 펌웨어도 무선(OTA)으로 업데이트할 수 있습니다.",
    notice: "구매 전 꼭 확인해주세요.\nEnhance Ltd.의 S3XY Commander(별매)와 호환되는 제품으로, Commander가 장착된 차량에서만 사용할 수 있습니다. 이 제품은 Commander에 'S3XY 버튼'으로 등록되어 동작합니다.\n\nDIY 키트에는 ESP32-C3 Super Mini 보드와 핀헤더(8핀 2줄)가 포함되어 있지 않습니다. 따로 준비해주세요.\n조립과 펌웨어 설치는 '설명서'의 EVG-SHIFTER 조립법과 펌웨어 설치 안내를 따라 직접 진행합니다.",
    details: [
      "!미포함: ESP32-C3 Super Mini 보드, 핀헤더 8핀 2줄 — 따로 준비해야 합니다",
      "호환: Enhance Ltd. S3XY Commander(별매)가 장착된 테슬라 — Commander의 S3XY 버튼으로 등록 (Enhance 정품 아님)",
      "입력: 레버 왼쪽 = 한 번 누름(Single click) / 오른쪽 = 두 번 누름(Double click) / 아래 = 길게 누름(Long click) 신호 (기능은 S3XY 앱에서 지정)",
      "길게 누르기: 버튼 1·2(3초) LED 켜기·끄기, 버튼 3(3.5초) 설정 모드, 버튼 3 + 버튼 1 함께(3.5초) 전체 초기화",
      "설정: Wi-Fi 'EVG-SHIFTER' 접속 → 192.168.0.1 한국어 웹 설정 화면 (장치 상태, LED·버튼 설정, 백업/복원, 로그)",
      "업데이트: 웹 설정 화면에서 OTA, 또는 설명서 페이지에서 PC로 USB 설치",
      "반응: 절전 없이 항상 대기, 연결 직후 보안 요청으로 Commander 연결·버튼 등록이 안정적, 끊긴 사이 누른 버튼도 연결되면 전송",
      "전원: 차량 USB-C 포트 (배터리 없음)",
      "숨김 기능: BRIDGE 모드(휴대폰 Wi-Fi 계기판·차량 제어) — 개발 중인 기능으로, 표시 기능이 완벽하지 않을 수 있습니다",
      "제작: 주문 후 FDM 3D 프린팅. 적층 무늬가 있을 수 있으며 사출품 같은 마감은 아닙니다",
      "포함: 전용 PCB, 택트 스위치 3개, LED 1개, 저항 1개, 스프링 2개, 볼트·너트·축 핀, 네오디움 자석, 3D 프린팅 부품(베이스, 뚜껑, 레버, 내부 축, 손잡이)",
      "따로 준비: 납땜 도구, 니퍼, 육각 렌치, 데이터 전송이 되는 USB-C 케이블",
      "펌웨어: 설명서 페이지에서 PC(Chrome·Edge)로 USB 설치"
    ],
    descImages: [],
    options: [
      {
        name: "레버 색상",
        choices: [
          { label: "블랙", add: 0, image: "images/evg-shifter-black.webp" },
          { label: "레드", add: 0, image: "images/evg-shifter-red.webp" }
        ]
      }
    ]
  },

  {
    id: "dc-combo-cover",
    hidden: false,                       // 목록에서 숨김 (다시 판매하려면 이 줄 삭제)
    name: "DC 콤보 커버",
    oldNames: [""],           // 예전 이름 (재고 계산 때 예전 주문도 세기 위함)
    subtitle: "CCS 콤보 1 어댑터 단자 보호 캡 · TPU",
    badge: "SALE",
    price: 3000,                       // 임시 가격
    images: [
      "images/dc-cover-detail.jpg",
      "images/dc-cover-1.jpg",
      "images/dc-cover-2.jpg",
      "images/dc-cover-3d.webp"
    ],
    description:
      "CCS 콤보 1 어댑터의 단자에 이물질이 들어가는 것을 막아 주는 커버입니다.\n" +
      "어댑터를 트렁크나 수납함에 넣어 두거나 들고 다닐 때 단자면을 덮어 먼지·모래 같은 이물질로부터 보호합니다.\n\n" +
      "고무와 플라스틱의 특성을 함께 가진 TPU로 출력해 유연하고 탄력이 있어, 눌러서 끼우고 손잡이(탭)를 잡아 당기면 쉽게 빠집니다.",
    notice: "충전할 때는 커버를 반드시 분리한 뒤 어댑터를 사용해 주세요.\n방수 제품이 아니며, 보관·이동 중 단자를 보호하는 덮개입니다.",
    details: [
      "호환: Enhance Ltd. S3XY Commander(별매)가 장착된 테슬라 — Commander의 S3XY 버튼으로 등록 (Enhance 정품 아님)",
      "구조: 세로형 레버 3개(바닥면과 90°), Ø3 황동관 축, 레버마다 Ø6 × 3T 네오디움 자석 2개로 클릭감, 택트 스위치 5 × 5 × 6 바닥 끼움",
      "전자부: ESP32-C3 Super Mini + 전용 PCB(20 × 34mm), 상태 LED — EVG SHIFTER와 동일",
      "레버 동작: 레버 1 = 한 번 누름 / 레버 2 = 두 번 누름 / 레버 3 = 길게 누름 신호 (기능은 S3XY 앱에서 지정)",
      "설정: Wi-Fi 'EVG-SHIFTER' 접속 → 192.168.0.1 한국어 웹 설정 화면",
      "업데이트: 웹 설정 화면에서 OTA, 또는 설명서 페이지에서 PC로 USB 설치 (EVG-SHIFTER 펌웨어 공용)",
      "전원: 차량 USB-C 포트",
      "숨김 기능: BRIDGE 모드 — 개발 중인 기능으로, 표시 기능이 완벽하지 않을 수 있습니다",
      "제작: 주문 후 FDM 3D 프린팅·조립. 적층 무늬가 있을 수 있으며 사출품 같은 마감은 아닙니다",
      "구성 옵션: 완제품(조립·펌웨어 설치 완료) / DIY 키트(직접 조립, 펌웨어는 설명서 페이지에서 USB 설치)"
    ],
    descImages: [],
    options: []
      }
    ]
  },

  {
    id: "s3xy-toggle-switch",
    hidden: true,                       // 목록에서 숨김 (다시 판매하려면 이 줄 삭제)
    name: "EVG TOGGLE",
    oldNames: ["S3XY TOGGLE SWITCH", "EVG TOGGLE SWITCH"],           // 예전 이름 (재고 계산 때 예전 주문도 세기 위함)
    subtitle: "세로형 토글 레버 · 자석 클릭감 · S3XY Commander용",
    badge: "NEW",
    price: 31000,                       // 임시 가격
    images: [
      "images/guides/s3xy-shifter-usage-cover.png",
      "images/guides/s3xy-shifter-settings.png"
    ],
    description:
      "EVG SHIFTER와 같은 기능을 세로형 토글 레버로 만든 버전입니다.\n" +
      "레버 3개가 바닥면과 90°로 서 있어, 토글 스위치를 젖히듯 손가락으로 툭 밀어 입력합니다.\n\n" +
      "레버마다 네오디움 자석 2개가 들어가 '딸깍' 하는 확실한 클릭감을 주고, 레버 축은 Ø3 황동관을 사용했습니다. " +
      "레버 아래 택트 스위치(5 × 5 × 6)가 바닥에 끼워져 입력을 받습니다.\n\n" +
      "한 번·두 번·길게 누르기 신호, 한국어 웹 설정 화면, OTA 업데이트 등 소프트웨어는 EVG SHIFTER와 똑같습니다.",
    notice: "구매 전 꼭 확인해주세요.\nEnhance Ltd.의 S3XY Commander(별매)와 호환되는 제품으로, Commander가 장착된 차량에서만 사용할 수 있습니다. 이 제품은 Commander에 'S3XY 버튼'으로 등록되어 동작합니다.",
    details: [
      "호환: Enhance Ltd. S3XY Commander(별매)가 장착된 테슬라 — Commander의 S3XY 버튼으로 등록 (Enhance 정품 아님)",
      "구조: 세로형 레버 3개(바닥면과 90°), Ø3 황동관 축, 레버마다 Ø6 × 3T 네오디움 자석 2개로 클릭감, 택트 스위치 5 × 5 × 6 바닥 끼움",
      "전자부: ESP32-C3 Super Mini + 전용 PCB(20 × 34mm), 상태 LED — EVG SHIFTER와 동일",
      "레버 동작: 레버 1 = 한 번 누름 / 레버 2 = 두 번 누름 / 레버 3 = 길게 누름 신호 (기능은 S3XY 앱에서 지정)",
      "설정: Wi-Fi 'EVG-SHIFTER' 접속 → 192.168.0.1 한국어 웹 설정 화면",
      "업데이트: 웹 설정 화면에서 OTA, 또는 설명서 페이지에서 PC로 USB 설치 (EVG-SHIFTER 펌웨어 공용)",
      "전원: 차량 USB-C 포트",
      "숨김 기능: BRIDGE 모드 — 개발 중인 기능으로, 표시 기능이 완벽하지 않을 수 있습니다",
      "제작: 주문 후 FDM 3D 프린팅·조립. 적층 무늬가 있을 수 있으며 사출품 같은 마감은 아닙니다",
      "구성 옵션: 완제품(조립·펌웨어 설치 완료) / DIY 키트(직접 조립, 펌웨어는 설명서 페이지에서 USB 설치)"
    ],
    descImages: [],
    options: [
      {
        name: "레버 색상",
        choices: [
          { label: "블랙", add: 0 },
          { label: "화이트", add: 0 },
          { label: "레드", add: 0 }
        ]
      },
      {
        name: "구성",
        choices: [
          { label: "완제품 (조립·펌웨어 설치 완료)", add: 0 },
          { label: "DIY 키트 (직접 조립)", add: 0 }      // 가격 차이가 정해지면 add 값 수정 (예: -5000)
        ]
      }
    ]
  }
];
