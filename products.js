// ============================================================
//  상품 데이터
//  - 상품 추가: { ... } 블록 하나를 복사해 붙여넣고 값만 바꾸세요. (블록 사이 쉼표 주의)
//  - id: 영문/숫자/하이픈, 상품끼리 겹치면 안 됨
//  - images: 첫 장이 목록 대표 이미지. 2장 이상이면 상세에 썸네일 표시
//  - options: 옵션 그룹 자유롭게 추가/삭제. add = 추가금액, image = 선택 시 큰 사진 변경
//  - 품절: 상품에 soldOut: true / 선택지에 soldOut: true
//  - description, notice 안에서 \n 은 줄바꿈
// ============================================================
window.PRODUCTS = [
  {
    id: "console-2",
    name: "센터콘솔 시프터 2구",
    subtitle: "하이랜드 · 주니퍼 Y 용",
    badge: "NEW",
    price: 31000,
    images: [],                 // 예: ["images/console2-1.jpg", "images/console2-2.jpg"]
    description: "센터콘솔에 장착하는 시프터입니다.\n시프터와 버튼 2구로 구성되어 있습니다.",
    notice: "구매 전 꼭 확인해주세요.\n차량 연식/옵션에 따라 장착이 불가할 수 있습니다.",
    details: [
      "소재: PETG",
      "제작 방식: 주문 후 3D 프린팅 제작",
      "제작 기간: 입금 확인 후 순차 제작 (약 3~7일)",
      "3D 프린팅 특성상 적층 무늬가 있을 수 있습니다."
    ],
    descImages: [],             // 상세 하단 긴 이미지 (예: ["images/detail-1.jpg"])
    options: [
      {
        name: "본체 색상",
        choices: [
          { label: "블랙", add: 0 },
          { label: "화이트", add: 0 }
        ]
      },
      {
        name: "시프터 색상",
        choices: [
          { label: "반투명", add: 0 },
          { label: "블랙", add: 0 },
          { label: "레드", add: 1000 }
        ]
      }
    ]
  },

  {
    id: "console-3",
    name: "센터콘솔 시프터 3구",
    subtitle: "하이랜드 · 주니퍼 Y 용",
    badge: "NEW",
    price: 32000,
    images: [],
    description: "시프터와 버튼 3구로 구성되어 있습니다.",
    details: [
      "소재: PETG",
      "제작 방식: 주문 후 3D 프린팅 제작"
    ],
    options: [
      {
        name: "본체 색상",
        choices: [
          { label: "블랙", add: 0 },
          { label: "화이트", add: 0 }
        ]
      }
    ]
  },

  {
    id: "valve-remover",
    name: "타이어 에어밸브캡 리무버",
    subtitle: "전 차종",
    badge: "",
    price: 5000,
    images: [],
    description: "에어밸브캡을 손쉽게 분리할 수 있는 도구입니다.",
    options: []
  }
];
