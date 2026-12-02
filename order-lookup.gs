/**
 * 주문 조회 API (구글 Apps Script)
 * - 구글폼 응답이 연결된 스프레드시트에서: 확장 프로그램 → Apps Script → 이 코드 붙여넣기
 * - 배포 → 새 배포 → 웹 앱 (실행: 나 / 액세스: 모든 사용자)
 * - 시트 1행 제목에 반드시 필요: 주문번호, 이름, 연락처
 *   선택: 주문내역, 총 결제금액, 처리상태, 택배사, 송장번호
 * - 주소·연락처는 응답에 포함하지 않고, 이름은 가려서(김*수) 돌려줍니다.
 *
 * 재고 차감용 (?mode=stock)
 * - 쇼핑몰 stock.js 의 재고에서 빼기 위해, 주문 시각과 '상품명·수량'만 돌려줍니다 (개인정보 없음).
 * - 처리상태에 '취소'가 들어간 주문은 세지 않습니다.
 * - 코드를 바꾼 뒤에는 배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포 해야 반영됩니다.
 */

var SHEET_NAME = "";   // 비우면 첫 번째 시트 사용. 응답 시트 이름이 다르면 적어주세요.
var MAX_RESULTS = 10;

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.mode === "stock") return stockSold();
  var name = String(p.name || "").trim();
  var phone = normPhone(p.phone);

  if (!name || phone.length < 9) return json({ ok: false, error: "bad_request" });

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
  if (!sh) return json({ ok: false, error: "no_sheet" });

  var data = sh.getDataRange().getDisplayValues();
  if (data.length < 2) return json({ ok: false, orders: [] });

  var head = data[0].map(function (h) { return String(h).trim(); });
  var col = function (title) { return head.indexOf(title); };
  var c = {
    ts: 0,
    no: col("주문번호"),
    name: col("이름"),
    phone: col("연락처"),
    items: col("주문내역"),
    total: col("총 결제금액"),
    status: col("처리상태"),
    carrier: col("택배사"),
    tracking: col("송장번호")
  };
  if (c.no < 0 || c.name < 0 || c.phone < 0) return json({ ok: false, error: "header" });

  var get = function (row, idx) { return idx >= 0 ? String(row[idx] || "").trim() : ""; };
  var out = [];

  for (var r = data.length - 1; r >= 1 && out.length < MAX_RESULTS; r--) {
    var row = data[r];
    if (get(row, c.name) !== name) continue;
    if (normPhone(get(row, c.phone)) !== phone) continue;
    out.push({
      no: get(row, c.no),
      date: get(row, c.ts),
      name: mask(get(row, c.name)),
      items: get(row, c.items),
      total: get(row, c.total),
      status: get(row, c.status) || "입금 대기",
      carrier: get(row, c.carrier),
      tracking: get(row, c.tracking)
    });
  }

  return json({ ok: out.length > 0, orders: out });
}

// 재고 차감용: 주문마다 { t: 주문 시각(ms), items: [[상품명, 수량], ...] }
function stockSold() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
  if (!sh) return json({ ok: false, error: "no_sheet" });

  var data = sh.getDataRange().getValues();
  if (data.length < 2) return json({ ok: true, orders: [] });

  var head = data[0].map(function (h) { return String(h).trim(); });
  var cItems = head.indexOf("주문내역");
  var cStatus = head.indexOf("처리상태");
  if (cItems < 0) return json({ ok: false, error: "header" });

  var out = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var ts = row[0];
    var t = ts instanceof Date ? ts.getTime() : Date.parse(String(ts));
    if (!t) continue;
    if (cStatus >= 0 && String(row[cStatus] || "").indexOf("취소") !== -1) continue;
    var items = parseItems(String(row[cItems] || ""));
    if (items.length) out.push({ t: t, items: items });
  }
  return json({ ok: true, orders: out });
}

// "1. 상품명\n   옵션\n   수량 2개 / 62,000원" → [["상품명", 2], ...]
function parseItems(text) {
  var list = [];
  var cur = null;
  text.split(/\r?\n/).forEach(function (line) {
    var m = line.match(/^\s*\d+\.\s+(.+?)\s*$/);
    if (m) { cur = [m[1], 0]; list.push(cur); return; }
    var q = line.match(/수량\s*(\d+)\s*개/);
    if (q && cur && !cur[1]) cur[1] = Number(q[1]);
  });
  return list.filter(function (x) { return x[1] > 0; });
}

// 숫자만 남기고 맨 앞 0 제거 (시트가 010 → 10 으로 바꿔 저장한 경우 대비)
function normPhone(s) {
  return String(s || "").replace(/\D/g, "").replace(/^0+/, "");
}

function mask(n) {
  n = String(n || "");
  if (n.length <= 1) return n;
  if (n.length === 2) return n.charAt(0) + "*";
  return n.charAt(0) + new Array(n.length - 1).join("*") + n.charAt(n.length - 1);
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
