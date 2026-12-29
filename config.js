// ============================================================
//  사이트 기본 설정 — 운영에 필요한 값은 대부분 여기서 바꿉니다.
// ============================================================
window.SHOP_CONFIG = {
  shopName: "EV 공작소",                         // 상단 로고 글자 / 브라우저 탭 제목
  logoImage: "",                             // 로고 이미지 경로 (예: "images/logo.png"), 비우면 글자 로고
  tagline: "테슬라를 위한\n3D 프린팅 · DIY 액세서리", // 메인 화면 큰 제목 (\n 은 줄바꿈)
  heroImage: "images/evg-shifter-hero2.webp",   // 메인 화면 오른쪽 제품 사진 (배경 없는 PNG/WebP, 비우면 숨김)
  heroImageAlt: "EVG SHIFTER 레드 · 블랙 · 롱버전",
  heroText: "EV 공작소 · 3D Print & DIY",    // 메인 제목 위 작은 라벨
  heroSub: "주문이 들어오면 직접 프린팅하고 조립해서 보내드려요.\n센터콘솔 시프터부터 차량과 연결되는 기기까지, 손으로 만든 전기차 용품을 만나보세요.", // 메인 제목 아래 설명 (비우면 숨김)
  homeNotice: "",                            // 메인 상품 목록 위 공지 (비우면 숨김, \n 줄바꿈)
  // 첫 화면 대표 상품 소개 (통째로 지우면 숨김). product / alt 는 products.js 의 id
  featured: {
    product: "evg-shifter",
    alt: "evg-shifter-diy",
    label: "대표 상품",
    title: "EVG SHIFTER",
    sub: "S3XY Commander에 연결하는 스토크(레버)형 3방향 버튼입니다.\n레버를 내리고 · 올리고 · 당기면 지정한 차량 기능이 바로 실행됩니다.",
    points: [
      "입력 즉시 전송 — 기다림 없는 빠른 반응",
      "레버 블랙 · 레드 · 롱버전(85mm) 중 선택, 가격 동일",
      "Wi-Fi 한국어 설정 화면 · 무선(OTA) 업데이트"
    ],
    video: "https://youtu.be/bE2fTr19uOc",   // 비우면 상품 첫 사진
    button: "완제품 보기",
    altButton: "DIY 키트 보기"
  },
  // 첫 화면 '무료로 받기' (guide 는 guides.js 의 id, 비우면 숨김)
  freebiesTitle: "무료로 받기",
  freebies: [
    { guide: "evg-overlay-usage", icon: "📱", title: "EVG 오버레이", text: "S3XY Commander 차량 정보를 휴대폰 화면 위에 작은 계기판으로 띄워 주는 무료 안드로이드 앱" },
    { guide: "lineageos-setupkit", icon: "📲", title: "삼성폰 설정 키트", text: "남는 갤럭시 공폰을 차량용으로 — 충전기를 꽂으면 40초 안에 부팅 (S10e 기준)" }
  ],
  footerNote: "EVG SHIFTER · EVG 오버레이는 Enhance Ltd.의 S3XY Commander와 함께 쓰도록 만든 호환 제품입니다.",
  // 맨 아래 상표·면책 문구 (\n 은 줄바꿈)
  trademarkNote:
    "면책: TESLA, TESLA MOTORS, MODEL S, MODEL 3, MODEL X, MODEL Y 및 TESLA·T 로고는 Tesla, Inc.의 등록 상표입니다. " +
    "S3XY, S3XY Commander, S3XY Buttons는 Enhance Ltd.의 상표 또는 제품명입니다.\n" +
    "EV 공작소는 자작품 판매 사이트로, Tesla, Inc. 및 Enhance Ltd.와 제휴·후원 관계가 없습니다. " +
    "이 사이트의 제품은 두 회사의 정품이 아니며 두 회사가 만들거나 승인한 제품도 아닙니다.\n" +
    "이 사이트에서 MODEL 3, MODEL Y, S3XY Commander 등의 이름은 호환되는 차량과 기기를 알리기 위한 목적으로만 사용합니다. " +
    "그 밖의 모든 상표와 등록 상표는 각 소유자의 자산입니다.",

  shippingFee: 3400,                         // 배송비 (원, 주문당 1회)
  shippingCarrier: "CU 편의점 택배",            // 택배사 (배송비 옆에 표시, 비우면 숨김)
  shippingPolicy: "재고가 있는 경우 오후 3시까지 입금 확인되면 당일 배송,\n재고가 없거나 오후 3시이후 입금 확인되면 익일 배송됩니다.",   // 배송 안내 (상품·장바구니·주문 완료 화면에 표시, 비우면 숨김)
  freeShippingOver: 0,                       // 이 금액 이상이면 무료배송 (0 = 사용 안 함)

  // 입금 계좌 (주문 완료 화면에 표시됨)
  bank: {
    name: "카카오뱅크",
    number: "3333-03-2192077",
    holder: "최용권"
  },
  depositDeadline: "주문 후 24시간 이내 미입금 시 자동 취소됩니다.",

  // 추가 입력칸 (예: 카페 닉네임). 필요 없으면 extraField: null
  extraField: { label: "카페 닉네임", placeholder: "선택 입력", required: false },

  // 개인정보 수집·이용 동의 문구
  privacyText:
    "수집 항목: 이름, 연락처, 배송 주소\n" +
    "이용 목적: 주문 확인, 상품 배송, 고객 문의 응대\n" +
    "보유 기간: 배송 완료 후 3개월 (이후 파기)",

  // 구매 전 유의사항 (면책 안내)
  //  - 상품 상세 / 설명서 / 주문서 / 하단 메뉴에 표시되고, 주문서에서는 동의해야 제출됩니다.
  //  - 전체 내용은 #/notice 페이지에 나옵니다.
  disclaimer: {
    title: "구매 전 유의사항 (자작품 면책 안내)",
    short: "본 상품은 자작품(DIY)입니다. 장착·사용으로 인한 차량 이상 동작이나 손해는 판매자의 고의·중대한 과실이 없는 한 책임지지 않습니다.",
    items: [
      "본 사이트의 상품은 3D 프린팅 등으로 직접 제작한 자작품(DIY)이며, 차량 제조사(Tesla, Inc.)나 S3XY Commander 제조사의 정품·인증 제품이 아니고 이들 회사와 관련이 없습니다.",
      "차량에 장착·연결하거나 차량 기능을 제어하는 상품은 차량 소프트웨어 업데이트, 연식·옵션 차이 등에 따라 정상 동작하지 않거나 예상과 다르게 동작할 수 있습니다.",
      "상품의 장착, 설정, 사용은 구매자 본인의 판단과 책임으로 이루어집니다. 설명서와 주의사항을 반드시 확인하고, 주행 중에는 상품을 조작하지 마세요.",
      "판매자의 고의 또는 중대한 과실이 없는 한, 상품의 장착·사용으로 발생한 차량의 이상 동작, 고장, 사고, 데이터 손실, 제조사 보증(워런티) 제한 및 그로 인한 직·간접적 손해에 대해 판매자는 책임지지 않습니다.",
      "구매자의 임의 개조·분해, 펌웨어 변경, 설명서와 다른 사용으로 생긴 문제는 판매자가 책임지지 않습니다.",
      "단, 상품 자체의 제작 불량이나 상품 설명과 다른 상품의 교환·환불, 그리고 전자상거래법 등 관계 법령이 보장하는 소비자의 권리(청약철회 등)는 이 안내로 제한되지 않습니다.",
      "주문서를 제출하면 위 내용을 확인하고 동의한 것으로 봅니다."
    ]
  },

  // 주문 조회용 Apps Script 웹 앱 주소 (README 4번). 비우면 "이 기기 주문내역"만 표시
  lookupUrl: "https://script.google.com/macros/s/AKfycbzqwScMudSHRqOFbSrd4QyArIJYrWmeNXEfDrmfw9M9SgcoGotRw9SHXu_3TcMo9bTC/exec",

  // 구글폼 연동 (README 1번)
  form: {
    action: "https://docs.google.com/forms/d/e/1FAIpQLSebIY4uz3VMowR_EKSmY1ZMu7_hGa8KkELFPmEdaoznW7rDWw/formResponse",
    entries: {
      orderNo: "entry.1420733207", // 주문번호
      name:    "entry.291948709",  // 이름
      phone:   "entry.391358768",  // 연락처
      address: "entry.47067501",   // 주소
      extra:   "entry.859383585",  // 카페 닉네임 (extraField 안 쓰면 지워도 됨)
      request: "entry.1674680399", // 요청사항
      items:   "entry.1060770167", // 주문내역
      total:   "entry.578065307"   // 총 결제금액
    }
  }
};
