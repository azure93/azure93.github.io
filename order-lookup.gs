/**
 * EV 공작소 주문 API (구글 Apps Script)
 *
 * 설치
 * - 구글폼 응답이 연결된 스프레드시트에서: 확장 프로그램 → Apps Script → 이 코드를 통째로 붙여넣기
 *   (script.google.com 에서 따로 만든 프로젝트라면 아래 SPREADSHEET_ID 에 응답 시트 주소를 꼭 넣어야 합니다)
 * - 아래 ADMIN_PASSWORD 에 관리자 비밀번호를 적기 (8자 이상, 이 저장소(GitHub)에는 절대 올리지 마세요)
 *   또는 Apps Script 왼쪽 ⚙ 프로젝트 설정 → 스크립트 속성 → ADMIN_PASSWORD 로 넣어도 됩니다 (이쪽이 우선).
 * - 배포 → 새 배포 → 유형: 웹 앱 (실행: 나 / 액세스: 모든 사용자) → 나온 웹 앱 주소를 config.js 의 lookupUrl 에 넣기
 * - 코드를 바꾼 뒤에는 배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포 해야 반영됩니다.
 *
 * 시트 1행 제목
 * - 반드시 필요: 주문번호, 이름, 연락처
 * - 있으면 사용: 주소, 카페 닉네임, 요청사항, 주문내역, 총 결제금액
 * - 관리용 (없으면 관리자 화면에서 처음 저장할 때 자동으로 만들어짐): 처리상태, 택배사, 송장번호, 관리메모, 상태변경일시
 *
 * 기능
 * - GET  ?name=이름&phone=연락처   : 고객 주문 조회 (이름은 가려서, 주소·연락처는 빼고 돌려줌)
 *                                    SHIFTER 주문(취소 제외)이 있으면 BRIDGE_PASSWORD 도 함께 돌려줌
 * - GET  ?mode=hit&t=view|download|flash&p=페이지&v=방문자ID… : 방문·다운로드 기록 (방문기록 시트)
 * - POST {mode:"admin_stats", key, days} : 관리자 방문·다운로드 통계
 * - GET  ?mode=stock               : 재고 차감용 (주문 시각과 상품명·수량만, 개인정보 없음 / '취소' 주문 제외)
 * - GET  ?mode=app_use&id&d&n&m&nav&f&ver : EVG 오버레이 앱이 보내는 하루 사용 요약 (동의한 사용자만, 별도 스프레드시트)
 * - GET  ?mode=app_forget&id=임의ID : 사용자가 동의를 끄면 그 ID 의 기록을 모두 삭제
 * - POST {mode:"admin_app", key}   : 관리자 앱 사용 통계
 * - POST {mode:"admin_list", key}  : 관리자 주문 목록 (비밀번호 필요)
 * - POST {mode:"admin_update", key, row, no, status, carrier, tracking, memo} : 관리자 상태 저장
 * - POST {mode:"admin_delete", key, row, no} : 관리자 주문 삭제 (시트에서 그 행을 지움, 되돌릴 수 없음)
 * - POST {mode:"admin_tg", key, act} : 새 주문 텔레그램 알림 설정 (find / connect / test / off)
 * - POST {mode:"order", action, entries, lines} : 주문 접수 — 재고 · 품절 옵션을 확인한 뒤 구글폼으로 넘김
 *                                   (사이트가 만든 stock.json 기준. 못 읽으면 확인 없이 넘김)
 * - POST {mode:"contact", type, product, orderNo, message, name, contact, pw} : 손님 의견 · 문의 ('의견문의' 시트, 텔레그램 알림)
 * - POST {mode:"contact_view", no, pw} / {mode:"contact_follow", no, pw, text} / {mode:"contact_check", items:[{no,pw}]}
 *        : 손님이 사이트의 '내 문의'에서 답변을 보고 이어서 글을 남김 ('문의대화' 시트)
 * - POST {mode:"admin_contact_reply", key, row, no, text} : 판매자 답변 (처리상태 → 답변 완료)
 * - POST {mode:"admin_contacts", key} / {mode:"admin_contact_update", key, row, no, status, memo} / {mode:"admin_contact_delete", key, row, no}
 *
 * 보안
 * - 관리자 비밀번호를 15분 안에 20번 틀리면 15분 동안 관리자 기능을 잠급니다 (대입 공격 방지)
 *
 * 새 주문 텔레그램 알림
 * - 텔레그램 @BotFather 에서 봇을 만들고 받은 토큰을 ⚙ 프로젝트 설정 → 스크립트 속성 → TELEGRAM_BOT_TOKEN 에 넣기
 * - 편집기 위쪽 함수 목록에서 setupOrderAlert 를 골라 ▶ 실행 (권한 허용 + 주문 접수 트리거 만들기, 한 번만)
 * - 봇에게 아무 말이나 보낸 뒤, 관리자 화면 → 알림 → 대화방 찾기 에서 받을 대화방 고르기
 *
 * 처리상태 값: 주문 접수(빈칸) → 주문확인 → 입금확인 → 택배발송 / 주문 취소
 */

var SPREADSHEET_ID = "";    // 응답 스프레드시트 주소 또는 ID (시트에서 연 Apps Script 면 비워도 됨)
                            // 예) "https://docs.google.com/spreadsheets/d/1AbC...xyz/edit"
var SHEET_NAME = "";        // 비우면 첫 번째 시트 사용. 응답 시트 이름이 다르면 적어주세요.
var MAX_RESULTS = 10;       // 고객 조회 최대 건수
var ADMIN_MAX = 300;        // 관리자 목록 최대 건수 (최근 주문부터)
var ADMIN_PASSWORD = "";    // ← 관리자 비밀번호 (GitHub 에 올리는 파일에는 비워 두세요)
var BRIDGE_PASSWORD = "";   // ← BRIDGE 모드 진입 비밀번호. SHIFTER 주문을 조회한 고객에게만 보여 줌 (GitHub 에는 비워 두세요)

var ADMIN_MAX_FAILS = 20;   // 관리자 비밀번호를 15분 안에 이만큼 틀리면 15분 잠금

var STATUS_LIST = ["주문 접수", "주문확인", "입금확인", "택배발송", "주문 취소"];
var ADMIN_COLS = ["처리상태", "택배사", "송장번호", "관리메모", "상태변경일시"];

// ---------------------------------------------------------------- GET
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.mode === "hit") return logHit(p);
    if (p.mode === "stock") return stockSold();
    if (p.mode === "app_use") return appUse(p);
    if (p.mode === "app_forget") return appForget(p);
    return customerLookup(p);
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

// ---------------------------------------------------------------- POST (관리자)
function doPost(e) {
  try {
    return handlePost(e);
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function handlePost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { body = {}; }

  if (body.mode === "order") return placeOrder(body);       // 손님 주문 (비밀번호 없음)
  if (body.mode === "contact") return placeContact(body);   // 손님 의견 · 문의 (비밀번호 없음)
  if (body.mode === "contact_view") return contactView(body);     // 손님: 내 문의 보기 (접수번호 + 문의 비밀번호)
  if (body.mode === "contact_follow") return contactFollow(body); // 손님: 이어서 글 남기기
  if (body.mode === "contact_check") return contactCheck(body);   // 손님: 이 기기의 문의 답변 여부

  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get("adm_fail") || 0);
  if (fails >= ADMIN_MAX_FAILS) {   // 너무 많이 틀리면 잠시 잠금
    Utilities.sleep(800);
    return json({ ok: false, error: "locked" });
  }
  if (!checkKey(body.key)) {
    cache.put("adm_fail", String(fails + 1), 900);
    Utilities.sleep(800);   // 비밀번호 대입 시도를 느리게
    return json({ ok: false, error: "auth" });
  }
  if (body.mode === "admin_list") return adminList();
  if (body.mode === "admin_update") return adminUpdate(body);
  if (body.mode === "admin_delete") return adminDelete(body);
  if (body.mode === "admin_ping") return json({ ok: true });
  if (body.mode === "admin_stats") return adminStats(body);
  if (body.mode === "admin_app") return adminAppStats();
  if (body.mode === "admin_tg") return adminTelegram(body);
  if (body.mode === "admin_contacts") return adminContacts();
  if (body.mode === "admin_contact_update") return adminContactUpdate(body);
  if (body.mode === "admin_contact_delete") return adminContactDelete(body);
  if (body.mode === "admin_contact_reply") return adminContactReply(body);
  return json({ ok: false, error: "bad_request" });
}

function checkKey(key) {
  var pw = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD") || ADMIN_PASSWORD;
  if (!pw || String(pw).length < 8) return false;   // 비밀번호를 안 정했으면 관리자 기능 잠금
  return String(key || "") === String(pw);
}

// ---------------------------------------------------------------- 공통
function getSheet() {
  var id = String(SPREADSHEET_ID || "").trim();
  var m = id.match(/\/d\/([A-Za-z0-9_-]{20,})/);
  if (m) id = m[1];
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("no_spreadsheet: SPREADSHEET_ID 에 응답 시트 주소를 넣어주세요");
  return SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
}

function headerMap(head) {
  var col = function (title) { return head.indexOf(title); };
  return {
    ts: 0,
    no: col("주문번호"),
    name: col("이름"),
    phone: col("연락처"),
    address: col("주소"),
    extra: col("카페 닉네임"),
    request: col("요청사항"),
    items: col("주문내역"),
    total: col("총 결제금액"),
    status: col("처리상태"),
    carrier: col("택배사"),
    tracking: col("송장번호"),
    memo: col("관리메모"),
    changed: col("상태변경일시")
  };
}

function cell(row, idx) { return idx >= 0 ? String(row[idx] == null ? "" : row[idx]).trim() : ""; }

function normStatus(s) {
  s = String(s || "").replace(/\s/g, "");
  if (!s) return "주문 접수";
  if (s.indexOf("취소") !== -1) return "주문 취소";
  if (s.indexOf("발송") !== -1 || s.indexOf("배송") !== -1) return "택배발송";
  if ((s.indexOf("입금") !== -1 && s.indexOf("대기") === -1) || s.indexOf("제작") !== -1) return "입금확인";
  if (s.indexOf("주문확인") !== -1 || s.indexOf("확인") !== -1) return "주문확인";
  return "주문 접수";
}

// ---------------------------------------------------------------- 고객 조회
function customerLookup(p) {
  var name = String(p.name || "").trim();
  var phone = normPhone(p.phone);
  if (!name || phone.length < 9) return json({ ok: false, error: "bad_request" });

  var sh = getSheet();
  if (!sh) return json({ ok: false, error: "no_sheet" });
  var data = sh.getDataRange().getDisplayValues();
  if (data.length < 2) return json({ ok: false, orders: [] });

  var c = headerMap(data[0].map(function (h) { return String(h).trim(); }));
  if (c.no < 0 || c.name < 0 || c.phone < 0) return json({ ok: false, error: "header" });

  var out = [];
  var shifter = false;
  for (var r = data.length - 1; r >= 1 && out.length < MAX_RESULTS; r--) {
    var row = data[r];
    if (cell(row, c.name) !== name) continue;
    if (normPhone(cell(row, c.phone)) !== phone) continue;
    out.push({
      no: cell(row, c.no),
      date: cell(row, c.ts),
      name: mask(cell(row, c.name)),
      items: cell(row, c.items),
      total: cell(row, c.total),
      status: normStatus(cell(row, c.status)),
      carrier: cell(row, c.carrier),
      tracking: cell(row, c.tracking),
      changed: cell(row, c.changed)
    });
    if (/SHIFTER/i.test(cell(row, c.items)) && normStatus(cell(row, c.status)) !== "주문 취소") shifter = true;
  }
  return json({ ok: out.length > 0, orders: out, bridge: shifter && BRIDGE_PASSWORD ? String(BRIDGE_PASSWORD) : "" });
}

// ---------------------------------------------------------------- 관리자 목록
function adminList() {
  var sh = getSheet();
  if (!sh) return json({ ok: false, error: "no_sheet" });
  var data = sh.getDataRange().getDisplayValues();
  if (data.length < 2) return json({ ok: true, orders: [], statuses: STATUS_LIST });

  var c = headerMap(data[0].map(function (h) { return String(h).trim(); }));
  if (c.no < 0) return json({ ok: false, error: "header" });

  var out = [];
  for (var r = data.length - 1; r >= 1 && out.length < ADMIN_MAX; r--) {
    var row = data[r];
    if (!cell(row, c.no) && !cell(row, c.name)) continue;
    out.push({
      row: r + 1,                       // 시트의 실제 행 번호
      no: cell(row, c.no),
      date: cell(row, c.ts),
      name: cell(row, c.name),
      phone: cell(row, c.phone),
      address: cell(row, c.address),
      extra: cell(row, c.extra),
      request: cell(row, c.request),
      items: cell(row, c.items),
      total: cell(row, c.total),
      status: normStatus(cell(row, c.status)),
      carrier: cell(row, c.carrier),
      tracking: cell(row, c.tracking),
      memo: cell(row, c.memo),
      changed: cell(row, c.changed)
    });
  }
  return json({ ok: true, orders: out, statuses: STATUS_LIST });
}

// ---------------------------------------------------------------- 관리자 저장
function adminUpdate(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = getSheet();
    if (!sh) return json({ ok: false, error: "no_sheet" });

    // 관리용 열이 없으면 1행 끝에 만들기
    var lastCol = sh.getLastColumn();
    var head = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
    ADMIN_COLS.forEach(function (t) {
      if (head.indexOf(t) === -1) {
        lastCol++;
        sh.getRange(1, lastCol).setValue(t);
        head.push(t);
      }
    });
    var c = headerMap(head);

    // 행 번호와 주문번호가 맞는지 확인 (그 사이 시트가 바뀌었으면 주문번호로 다시 찾기)
    var rowNo = Number(b.row) || 0;
    var no = String(b.no || "").trim();
    if (!no) return json({ ok: false, error: "bad_request" });
    if (!(rowNo >= 2 && String(sh.getRange(rowNo, c.no + 1).getDisplayValue()).trim() === no)) {
      rowNo = 0;
      var nos = sh.getRange(1, c.no + 1, sh.getLastRow(), 1).getDisplayValues();
      for (var i = nos.length - 1; i >= 1; i--) {
        if (String(nos[i][0]).trim() === no) { rowNo = i + 1; break; }
      }
      if (!rowNo) return json({ ok: false, error: "not_found" });
    }

    var status = String(b.status || "").trim();
    if (STATUS_LIST.indexOf(status) === -1) return json({ ok: false, error: "bad_status" });

    var prev = normStatus(sh.getRange(rowNo, c.status + 1).getDisplayValue());
    sh.getRange(rowNo, c.status + 1).setValue(status === "주문 접수" ? "" : status);
    if (b.carrier != null) sh.getRange(rowNo, c.carrier + 1).setValue(String(b.carrier).slice(0, 40));
    if (b.tracking != null) sh.getRange(rowNo, c.tracking + 1).setNumberFormat("@").setValue(String(b.tracking).replace(/[^0-9A-Za-z-]/g, "").slice(0, 40));
    if (b.memo != null) sh.getRange(rowNo, c.memo + 1).setValue(String(b.memo).slice(0, 500));
    var changed = "";
    if (prev !== status) {
      changed = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm");
      sh.getRange(rowNo, c.changed + 1).setValue(changed);
    }
    return json({ ok: true, row: rowNo, status: status, changed: changed });
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- 재고 차감용
// 주문마다 { t: 주문 시각(ms), items: [[상품명, 수량], ...] }
function stockSold() {
  var sh = getSheet();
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

// ---------------------------------------------------------------- 방문 · 다운로드 기록
// 사이트가 페이지를 볼 때 / 파일을 내려받을 때 GET ?mode=hit 로 보내는 짧은 기록을 '방문기록' 시트에 쌓음
// (개인정보 없음: 브라우저 임의 ID, 페이지, 들어온 사이트 도메인, PC/모바일)
var STATS_SHEET = "방문기록";
var STATS_MAX_ROWS = 60000;   // 이보다 많아지면 오래된 기록부터 1만 줄 지움

function getSS() {
  var id = String(SPREADSHEET_ID || "").trim();
  var m = id.match(/\/d\/([A-Za-z0-9_-]{20,})/);
  if (m) id = m[1];
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("no_spreadsheet: SPREADSHEET_ID 에 응답 시트 주소를 넣어주세요");
  return ss;
}

function statsSheet(create) {
  var ss = getSS();
  var sh = ss.getSheetByName(STATS_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(STATS_SHEET);
    sh.appendRow(["시각", "방문자", "종류", "페이지", "들어온 곳", "기기", "파일"]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function logHit(p) {
  var type = String(p.t || "view");
  if (["view", "download", "flash"].indexOf(type) === -1) return ContentService.createTextOutput("skip");
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return ContentService.createTextOutput("busy");
  try {
    var sh = statsSheet(true);
    sh.appendRow([
      new Date(),
      String(p.v || "").replace(/[^0-9a-z]/gi, "").slice(0, 20),
      type,
      String(p.p || "/").slice(0, 100),
      String(p.r || "").replace(/[^0-9a-z.\-]/gi, "").slice(0, 80),
      p.d === "mobile" ? "mobile" : "pc",
      String(p.x || "").slice(0, 120)
    ]);
    if (sh.getLastRow() > STATS_MAX_ROWS) sh.deleteRows(2, 10000);
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput("ok");
}

function adminStats(b) {
  var days = Math.min(Math.max(Number(b.days) || 30, 1), 180);
  var tz = "Asia/Seoul";
  var now = new Date();
  var dayKey = function (d) { return Utilities.formatDate(d, tz, "yyyy-MM-dd"); };
  var todayKey = dayKey(now);
  var keys = [];
  for (var i = days - 1; i >= 0; i--) keys.push(dayKey(new Date(now.getTime() - i * 86400000)));
  var daily = {};
  keys.forEach(function (k) { daily[k] = { views: 0, v: {} }; });
  var since = new Date(keys[0] + "T00:00:00+09:00").getTime();
  var since7 = new Date(keys[Math.max(0, keys.length - 7)] + "T00:00:00+09:00").getTime();

  var pages = {}, refs = {}, devs = {}, dl30 = {}, dlAll = {};
  var tot = { today: { views: 0, v: {} }, d7: { views: 0, v: {} }, d30: { views: 0, v: {} } };

  var sh = statsSheet(false);
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues();
    data.forEach(function (r) {
      var ts = r[0] instanceof Date ? r[0].getTime() : Date.parse(String(r[0]));
      if (!ts) return;
      var vid = String(r[1] || "?"), type = String(r[2] || "");
      if (type !== "view") {
        var name = String(r[6] || type);
        dlAll[name] = (dlAll[name] || 0) + 1;
        if (ts >= since) dl30[name] = (dl30[name] || 0) + 1;
        return;
      }
      if (ts < since) return;
      var k = dayKey(new Date(ts));
      if (daily[k]) { daily[k].views++; daily[k].v[vid] = 1; }
      tot.d30.views++; tot.d30.v[vid] = 1;
      if (ts >= since7) { tot.d7.views++; tot.d7.v[vid] = 1; }
      if (k === todayKey) { tot.today.views++; tot.today.v[vid] = 1; }
      var pg = String(r[3] || "/");
      pages[pg] = (pages[pg] || 0) + 1;
      var ref = String(r[4] || "");
      if (ref) refs[ref] = (refs[ref] || 0) + 1;
      var dev = String(r[5] || "pc");
      devs[dev] = devs[dev] || {};
      devs[dev][vid] = 1;
    });
  }
  var top = function (o, n) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n); };
  var cnt = function (o) { return Object.keys(o).length; };
  var devices = {};
  Object.keys(devs).forEach(function (k) { devices[k] = cnt(devs[k]); });
  return json({
    ok: true,
    days: keys.map(function (k) { return { d: k, views: daily[k].views, visitors: cnt(daily[k].v) }; }),
    totals: {
      today: { views: tot.today.views, visitors: cnt(tot.today.v) },
      d7: { views: tot.d7.views, visitors: cnt(tot.d7.v) },
      d30: { views: tot.d30.views, visitors: cnt(tot.d30.v) }
    },
    pages: top(pages, 20),
    refs: top(refs, 10),
    devices: devices,
    downloads: Object.keys(dlAll).map(function (k) { return [k, dl30[k] || 0, dlAll[k]]; }).sort(function (a, b) { return b[2] - a[2]; })
  });
}

// ---------------------------------------------------------------- EVG 오버레이 앱 사용 통계
// 동의한 사용자의 앱이 하루 한 번 보내는 전날 요약. 주문 정보와 섞이지 않게 별도 스프레드시트에 저장
// (처음 받을 때 내 드라이브에 자동으로 만들고, 주소는 스크립트 속성 APP_STATS_ID 에 기억)
// 받는 것: 임의 ID, 날짜, 사용 횟수, 사용 시간(분), 연동 내비 종류, 켜 둔 기능, 앱 버전. 그 밖의 값은 버림
// 1년이 지난 기록은 자동 삭제. 항목이나 기간을 바꾸면 앱의 동의 화면과 사이트 처리방침(#/privacy)도 같이 바꿀 것
var APP_KEEP_DAYS = 365;
var APP_NAVS = ["naver", "tmap", "kakao", "other", "none"];
var APP_FEATS = ["cam", "sec", "eco", "snd", "car"];
var APP_ID_RE = /^u[0-9a-f]{32}$/;

function appSheet(create) {
  var pr = PropertiesService.getScriptProperties();
  var id = String(pr.getProperty("APP_STATS_ID") || "").trim();
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  if (!create) return null;
  var ss = SpreadsheetApp.create("EVG 오버레이 앱 사용 통계");
  var sh = ss.getSheets()[0];
  sh.getRange("A:H").setNumberFormat("@");   // 날짜·버전이 숫자로 바뀌지 않게 글자로 저장
  sh.appendRow(["날짜", "임의ID", "횟수", "분", "내비", "기능", "버전", "받은날"]);
  sh.setFrozenRows(1);
  pr.setProperty("APP_STATS_ID", ss.getId());
  return sh;
}

function appDay(ms) { return Utilities.formatDate(new Date(ms), "Asia/Seoul", "yyyy-MM-dd"); }
function appInt(v, max) { var n = Math.floor(Number(v)); return n >= 0 ? Math.min(n, max) : 0; }

function appRows(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 8).getDisplayValues();
}

/** 조건에 맞는 줄만 삭제 (아래에서부터) */
function appDeleteRows(sh, test) {
  var rows = appRows(sh), n = 0;
  if (rows.length && rows.every(test)) sh.insertRowAfter(sh.getLastRow());   // 고정 행만 남기고 모두 지울 수는 없어서
  for (var i = rows.length - 1; i >= 0; i--) {
    if (!test(rows[i])) continue;
    var end = i;
    while (i > 0 && test(rows[i - 1])) i--;
    sh.deleteRows(i + 2, end - i + 1);
    n += end - i + 1;
  }
  return n;
}

function appPurge(sh) {
  var today = appDay(Date.now());
  var pr = PropertiesService.getScriptProperties();
  if (pr.getProperty("APP_PURGED") === today) return;   // 하루 한 번
  var old = appDay(Date.now() - APP_KEEP_DAYS * 86400000);
  appDeleteRows(sh, function (r) { return r[0] < old; });
  pr.setProperty("APP_PURGED", today);
}

function appUse(p) {
  var id = String(p.id || ""), d = String(p.d || "");
  var now = Date.now();
  if (!APP_ID_RE.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return json({ ok: false, error: "bad_request" });
  // 너무 오래되었거나 미래인 날짜는 저장하지 않고 받은 것으로 처리 (앱이 계속 다시 보내지 않게)
  if (d < appDay(now - 40 * 86400000) || d > appDay(now + 86400000)) return json({ ok: true, skip: "date" });
  var nav = APP_NAVS.indexOf(String(p.nav)) >= 0 ? String(p.nav) : "none";
  var feats = String(p.f || "").split(",").filter(function (x, i, a) { return APP_FEATS.indexOf(x) >= 0 && a.indexOf(x) === i; }).join(",");
  var ver = (String(p.ver || "").match(/^\d+(\.\d+){0,3}/) || ["?"])[0];
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return json({ ok: false, error: "busy" });   // 앱이 30분 뒤 다시 보냄
  try {
    var sh = appSheet(true);
    appPurge(sh);
    if (sh.getLastRow() > STATS_MAX_ROWS) return json({ ok: false, error: "full" });
    sh.appendRow([d, id, appInt(p.n, 500), appInt(p.m, 1440), nav, feats, "v" + ver, appDay(now)]);
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true });
}

function appForget(p) {
  var id = String(p.id || "");
  if (!APP_ID_RE.test(id)) return json({ ok: false, error: "bad_request" });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return json({ ok: false, error: "busy" });
  try {
    var sh = appSheet(false);
    var n = sh ? appDeleteRows(sh, function (r) { return r[1] === id; }) : 0;
    return json({ ok: true, deleted: n });
  } finally {
    lock.releaseLock();
  }
}

function adminAppStats() {
  var sh = appSheet(false);
  if (sh) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(8000)) { try { appPurge(sh); } finally { lock.releaseLock(); } }
  }
  var now = Date.now(), DAY = 86400000, keys = [], i;
  for (i = 30; i >= 1; i--) keys.push(appDay(now - i * DAY));   // 앱은 전날 요약을 보내므로 어제까지
  var from7 = keys[23], from30 = keys[0], yday = keys[29];
  // 같은 날·같은 ID 가 두 번 들어왔으면(응답이 끊겨 다시 보낸 경우) 나중 것만
  var uniq = {}, first = {};
  appRows(sh).forEach(function (r) {
    uniq[r[0] + "|" + r[1]] = r;
    if (!first[r[1]] || r[0] < first[r[1]]) first[r[1]] = r[0];
  });
  var days = {}, u7 = {}, u30 = {}, nMin = 0, nUse = 0, nDays = 0;
  keys.forEach(function (k) { days[k] = 0; });
  Object.keys(uniq).sort().forEach(function (k) {   // 날짜순
    var r = uniq[k], d = r[0], id = r[1], m = Number(r[3]) || 0;
    if (d < from30 || d > yday) return;
    days[d]++;
    if (d >= from7) u7[id] = 1;
    var u = u30[id] || (u30[id] = { m: 0, d: 0, f: {} });
    u.m += m; u.d++; u.nav = r[4]; u.ver = r[6];     // 내비·버전은 가장 최근 값
    String(r[5]).split(",").forEach(function (f) { if (f) u.f[f] = 1; });
    nMin += m; nUse += Number(r[2]) || 0; nDays++;
  });
  var ids = Object.keys(u30), navi = {}, feats = {}, vers = {}, dist = [0, 0, 0, 0];
  var add = function (o, k) { o[k] = (o[k] || 0) + 1; };
  ids.forEach(function (id) {
    var u = u30[id], a = u.m / u.d;
    add(navi, u.nav); add(vers, String(u.ver).replace(/^v/, ""));
    Object.keys(u.f).forEach(function (f) { add(feats, f); });
    dist[a < 30 ? 0 : a < 60 ? 1 : a < 120 ? 2 : 3]++;
  });
  var sum7 = keys.slice(23).reduce(function (s, k) { return s + days[k]; }, 0);
  return json({
    ok: true,
    days: keys.map(function (k) { return { d: k, users: days[k] }; }),
    yesterday: days[yday], d7: Object.keys(u7).length, avg7: Math.round(sum7 / 7),
    d30: ids.length, new30: ids.filter(function (id) { return first[id] >= from30; }).length,
    min: nDays ? Math.round(nMin / nDays) : 0, uses: nDays ? Math.round(nUse / nDays * 10) / 10 : 0,
    navi: navi, feats: feats, vers: vers, dist: dist
  });
}

// ---------------------------------------------------------------- 새 주문 텔레그램 알림
//  봇 토큰: ⚙ 프로젝트 설정 → 스크립트 속성 TELEGRAM_BOT_TOKEN (GitHub 에는 올리지 마세요)
//  받을 대화방: 관리자 화면 → 알림 → 대화방 찾기 (스크립트 속성 TG_CHAT 에 저장됨)
//  알림에는 연락처 · 주소를 넣지 않음 (이름은 가림). 알림이 실패해도 주문 접수에는 영향 없음
var TELEGRAM_BOT_TOKEN = "";   // 스크립트 속성 대신 여기에 넣어도 됨 (GitHub 에는 비워 두세요)

function props() { return PropertiesService.getScriptProperties(); }
function botToken() { return String(props().getProperty("TELEGRAM_BOT_TOKEN") || TELEGRAM_BOT_TOKEN || "").trim(); }

function telegram(method, body) {
  var r = UrlFetchApp.fetch("https://api.telegram.org/bot" + botToken() + "/" + method, {
    method: "post", contentType: "application/json", payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var d = {};
  try { d = JSON.parse(r.getContentText()); } catch (e) { d = {}; }
  if (!d.ok) throw new Error(String(d.description || r.getResponseCode()).slice(0, 150));
  return d.result;
}

function hasOrderTrigger() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "onOrderSubmit"; });
}
function safeTrigger() { try { return hasOrderTrigger(); } catch (e) { return false; } }

// 편집기에서 한 번 실행: 권한 허용 + 폼 제출(주문 접수) 트리거 만들기
function setupOrderAlert() {
  if (!hasOrderTrigger()) ScriptApp.newTrigger("onOrderSubmit").forSpreadsheet(getSS()).onFormSubmit().create();
  UrlFetchApp.fetch("https://api.telegram.org", { muteHttpExceptions: true });   // 외부 요청 권한 확인용
  Logger.log("주문 알림 트리거: " + (hasOrderTrigger() ? "있음" : "없음") + " / 봇 토큰: " + (botToken() ? "있음" : "없음 (스크립트 속성 TELEGRAM_BOT_TOKEN)"));
}

// 구글폼 응답이 시트에 들어올 때 실행 (setupOrderAlert 가 만든 트리거)
function onOrderSubmit(e) {
  try {
    if (!botToken()) return;
    var chat = props().getProperty("TG_CHAT");
    if (!chat) return;
    var v = (e && e.namedValues) || {};
    if (!v["주문번호"] && e && e.range) {   // 질문 제목이 달라 namedValues 로 못 찾으면 시트 1행 제목으로
      var sh = e.range.getSheet();
      var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
      var row = sh.getRange(e.range.getRow(), 1, 1, sh.getLastColumn()).getDisplayValues()[0];
      v = {};
      head.forEach(function (h, i) { v[String(h).trim()] = [row[i]]; });
    }
    var g = function (k) { return String((v[k] && v[k][0]) || "").trim(); };
    var lines = ["🛒 EV 공작소 새 주문"];
    if (g("주문번호")) lines.push("주문번호: " + g("주문번호"));
    if (g("이름")) lines.push("주문자: " + mask(g("이름")));
    if (g("주문내역")) lines.push("", g("주문내역"));
    if (g("총 결제금액")) lines.push("", "총 결제금액: " + g("총 결제금액"));
    if (g("요청사항")) lines.push("요청사항 있음");
    lines.push("", "관리자 화면: https://azure93.github.io/#/admin");
    var err = "";
    try {
      telegram("sendMessage", { chat_id: chat, text: lines.join("\n").slice(0, 4000), disable_web_page_preview: true });
    } catch (x) {
      err = Utilities.formatDate(new Date(), "Asia/Seoul", "MM-dd HH:mm") + " " + x.message;
    }
    props().setProperty("TG_ERROR", err);
  } catch (x2) {
    console.error("telegram " + x2);
  }
}

function adminTelegram(b) {
  if (!botToken()) return json({ ok: true, state: "no_token", trigger: safeTrigger() });
  try {
    if (b.act === "find") {   // 봇에게 말을 건 대화방 찾기
      var seen = {}, order = [];
      telegram("getUpdates", { limit: 100, timeout: 0 }).forEach(function (u) {
        var m = u.message || u.my_chat_member || u.channel_post;
        var c = m && m.chat;
        if (!c) return;
        if (!seen[c.id]) order.push(c.id);
        seen[c.id] = { id: String(c.id), name: c.title || [c.first_name, c.last_name].filter(Boolean).join(" ") || c.username || String(c.id) };
      });
      return json({ ok: true, chats: order.reverse().map(function (k) { return seen[k]; }) });
    }
    var p = props();
    if (b.act === "connect") {
      if (!/^-?\d{3,20}$/.test(String(b.chat))) return json({ ok: false, error: "bad_chat" });
      telegram("sendMessage", { chat_id: String(b.chat), text: "✅ EV 공작소 주문 알림이 연결됐어요. 새 주문이 들어오면 여기로 알려드릴게요." });
      p.setProperties({ TG_CHAT: String(b.chat), TG_NAME: String(b.name || "").slice(0, 60), TG_ERROR: "" });
    } else if (b.act === "test") {
      telegram("sendMessage", { chat_id: p.getProperty("TG_CHAT"), text: "🔔 EV 공작소 알림 시험입니다." });
      p.setProperty("TG_ERROR", "");
    } else if (b.act === "off") {
      p.deleteProperty("TG_CHAT");
    }
    var chat = p.getProperty("TG_CHAT");
    return json({ ok: true, state: chat ? "on" : "off", name: p.getProperty("TG_NAME") || "", error: p.getProperty("TG_ERROR") || "", trigger: safeTrigger() });
  } catch (x) {
    return json({ ok: false, error: "telegram", detail: x.message });
  }
}

// ---------------------------------------------------------------- 주문 접수 (재고 · 품절 확인 후 구글폼으로 전달)
//  사이트를 올릴 때 GitHub Actions 가 stock.js · products.js 를 검사하고 stock.json 을 만듭니다.
//  그 stock.json 으로 품절 옵션과 남은 수량을 확인하고, 통과한 주문만 구글폼으로 넘깁니다.
//  stock.json 을 읽지 못하면 확인 없이 넘깁니다 (주문을 놓치지 않도록).
var SITE_URL = "https://azure93.github.io/";
var FORM_RE = /^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/formResponse$/;

function siteData() {
  try {
    var r = UrlFetchApp.fetch(SITE_URL + "stock.json?t=" + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    var d = JSON.parse(r.getContentText());
    return d && Array.isArray(d.products) ? d : null;
  } catch (e) {
    return null;
  }
}

// 취소가 아닌 주문들의 [시각, [[상품명, 수량], …]]
function soldList() {
  var sh = getSheet();
  var data = sh ? sh.getDataRange().getValues() : [];
  if (data.length < 2) return [];
  var head = data[0].map(function (h) { return String(h).trim(); });
  var cItems = head.indexOf("주문내역"), cStatus = head.indexOf("처리상태");
  if (cItems < 0) return [];
  var out = [];
  for (var r = 1; r < data.length; r++) {
    var ts = data[r][0];
    var t = ts instanceof Date ? ts.getTime() : Date.parse(String(ts));
    if (!t) continue;
    if (cStatus >= 0 && String(data[r][cStatus] || "").indexOf("취소") !== -1) continue;
    out.push({ t: t, items: parseItems(String(data[r][cItems] || "")) });
  }
  return out;
}

function sinceMs(s) {
  var m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  return m ? Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":00+09:00") : 0;
}

function placeOrder(b) {
  var lines = Array.isArray(b.lines) ? b.lines : [];
  var entries = b.entries && typeof b.entries === "object" ? b.entries : {};
  if (!lines.length || lines.length > 30) return json({ ok: false, error: "bad_request" });
  var payload = {};
  Object.keys(entries).forEach(function (k) {
    if (/^entry\.\d+$/.test(k)) payload[k] = String(entries[k] == null ? "" : entries[k]).slice(0, 3000);
  });
  if (!Object.keys(payload).length) return json({ ok: false, error: "bad_request" });

  var site = siteData();
  var action = (site && site.form && site.form.action) || String(b.action || "");
  if (!FORM_RE.test(action)) return json({ ok: false, error: "form" });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (site) {
      var find = function (id) { return site.products.filter(function (x) { return x.id === id; })[0]; };
      var need = {};
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i] || {};
        var p = find(String(l.pid));
        var qty = Number(l.qty);
        if (!p || p.hidden || !(qty >= 1 && qty <= 99 && Math.floor(qty) === qty)) return json({ ok: false, error: "changed" });
        if (p.soldOut) return json({ ok: false, error: "stock" });
        var own = (site.stock[p.id] && site.stock[p.id].colors) || {};
        var sel = l.sel || {};
        for (var j = 0; j < p.options.length; j++) {
          var o = p.options[j], label = String(sel[o.name] || "");
          if (o.choices.indexOf(label) === -1) return json({ ok: false, error: "changed" });
          var v = own[label] !== undefined ? own[label] : (site.colors || {})[label];
          if (v === 0) return json({ ok: false, error: "color" });
        }
        need[p.id] = (need[p.id] || 0) + qty;
      }
      var sold = null;
      var ids = Object.keys(need);
      for (var k = 0; k < ids.length; k++) {
        var st = site.stock[ids[k]];
        if (!st || typeof st.qty !== "number") continue;   // 수량 제한 없는 상품
        if (!sold) sold = soldList();
        var pp = find(ids[k]);
        var names = [pp.name].concat(pp.oldNames || []), from = sinceMs(st.since), used = 0;
        sold.forEach(function (s) {
          if (s.t >= from) s.items.forEach(function (it) { if (names.indexOf(it[0]) !== -1) used += it[1]; });
        });
        if (need[ids[k]] > Math.max(0, st.qty - used)) return json({ ok: false, error: "stock" });
      }
    }
    var res = UrlFetchApp.fetch(action, { method: "post", payload: payload, muteHttpExceptions: true, followRedirects: true });
    if (res.getResponseCode() >= 400) return json({ ok: false, error: "form", code: res.getResponseCode() });
    Utilities.sleep(1500);   // 응답이 시트에 들어갈 때까지 잠깐 기다려, 바로 이어진 주문도 정확히 세도록
    return json({ ok: true, checked: !!site });
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- 관리자 주문 삭제
//  응답 시트에서 그 주문 행을 지웁니다 (되돌릴 수 없음). 구글폼 자체의 '응답' 목록에는 남아 있으니 필요하면 폼에서 따로 지우세요.
function adminDelete(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = getSheet();
    if (!sh) return json({ ok: false, error: "no_sheet" });
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
    var c = headerMap(head);
    var no = String(b.no || "").trim();
    if (!no || c.no < 0) return json({ ok: false, error: "bad_request" });

    // 행 번호와 주문번호가 맞는지 확인 (그 사이 시트가 바뀌었으면 주문번호로 다시 찾기)
    var rowNo = Number(b.row) || 0;
    if (!(rowNo >= 2 && rowNo <= sh.getLastRow() && String(sh.getRange(rowNo, c.no + 1).getDisplayValue()).trim() === no)) {
      rowNo = 0;
      var nos = sh.getRange(1, c.no + 1, sh.getLastRow(), 1).getDisplayValues();
      for (var i = nos.length - 1; i >= 1; i--) {
        if (String(nos[i][0]).trim() === no) { rowNo = i + 1; break; }
      }
      if (!rowNo) return json({ ok: false, error: "not_found" });
    }
    sh.deleteRow(rowNo);
    return json({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- 의견 · 문의
//  사이트 #/contact 에서 보낸 글을 '의견문의' 시트에 쌓고, 텔레그램 알림이 켜져 있으면 같은 대화방으로 알림
//  (알림에는 이름 · 연락처를 넣지 않음). 자동 등록 방지: 숨은 칸(homepage) + 10분에 30건 제한
//  손님과 판매자가 주고받는 글은 '문의대화' 시트에 한 줄씩 쌓임 (접수번호 · 일시 · 보낸이 · 내용)
//  손님은 접수번호 + 문의 비밀번호로 사이트의 '내 문의'에서 답변을 보고 이어서 글을 남김
var CONTACT_SHEET = "의견문의";
var THREAD_SHEET = "문의대화";
var CONTACT_TYPES = ["제품 문의", "주문 · 배송", "불량 · A/S", "의견 · 제안"];
var CONTACT_STATUSES = ["새 문의", "확인 중", "답변 완료"];
var CONTACT_HEAD = ["접수일시", "접수번호", "종류", "관련 상품", "이름", "연락처", "주문번호", "내용", "처리상태", "관리메모", "처리일시", "비밀번호"];
var THREAD_HEAD = ["접수번호", "일시", "보낸이", "내용"];
var CONTACT_PW_FAILS = 6;   // 같은 접수번호로 비밀번호를 이만큼 틀리면 15분 잠금

function contactSheet(create) {
  var ss = getSS();
  var sh = ss.getSheetByName(CONTACT_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(CONTACT_SHEET);
    sh.appendRow(CONTACT_HEAD);
    sh.setFrozenRows(1);
    sh.setColumnWidth(8, 420);
  }
  if (sh) ensureHead(sh, CONTACT_HEAD);
  return sh;
}

function threadSheet(create) {
  var ss = getSS();
  var sh = ss.getSheetByName(THREAD_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(THREAD_SHEET);
    sh.appendRow(THREAD_HEAD);
    sh.setFrozenRows(1);
    sh.setColumnWidth(4, 520);
  }
  return sh;
}

// 예전에 만든 시트에 없는 머리글(예: 비밀번호)은 오른쪽 끝에 붙여 줌
function ensureHead(sh, head) {
  var last = Math.max(sh.getLastColumn(), 1);
  var cur = sh.getRange(1, 1, 1, last).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  var missing = head.filter(function (h) { return cur.indexOf(h) === -1; });
  if (missing.length) sh.getRange(1, last + 1, 1, missing.length).setValues([missing]);
}

// 시트에서 수식으로 읽히지 않게 (= + - @ 로 시작하면 앞에 ' 붙임)
function cellText(v, max) {
  var s = String(v == null ? "" : v).replace(/\r\n?/g, "\n").trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function pwHash(no, pw) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "evg|" + no + "|" + pw, Utilities.Charset.UTF_8);
  return raw.map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}

function validPw(pw) {
  pw = String(pw || "");
  return pw.length >= 4 && pw.length <= 20;
}

function now_() { return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm:ss"); }

function tgNotify(lines) {
  try {   // 텔레그램 알림 (실패해도 접수에는 영향 없음)
    var chat = props().getProperty("TG_CHAT");
    if (botToken() && chat) telegram("sendMessage", { chat_id: chat, text: lines.join("\n"), disable_web_page_preview: true });
  } catch (x) {
    props().setProperty("TG_ERROR", Utilities.formatDate(new Date(), "Asia/Seoul", "MM-dd HH:mm") + " " + x.message);
  }
}

function placeContact(b) {
  if (String(b.homepage || "").trim()) return json({ ok: true, no: "-" });   // 숨은 칸을 채운 자동 등록: 저장하지 않음
  var msg = cellText(b.message, 2000);
  if (msg.replace(/\s/g, "").length < 5) return json({ ok: false, error: "bad_request" });
  if (!validPw(b.pw)) return json({ ok: false, error: "pw" });
  var type = CONTACT_TYPES.indexOf(String(b.type)) !== -1 ? String(b.type) : "의견 · 제안";

  var cache = CacheService.getScriptCache();
  var n = Number(cache.get("ct_n") || 0);
  if (n >= 30) return json({ ok: false, error: "rate" });
  cache.put("ct_n", String(n + 1), 600);

  var product = cellText(b.product, 60), name = cellText(b.name, 40), contact = cellText(b.contact, 80), orderNo = cellText(b.orderNo, 40);
  var now = new Date();
  var no = "Q" + Utilities.formatDate(now, "Asia/Seoul", "yyMMdd-HHmmss") + Math.floor(Math.random() * 90 + 10);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = contactSheet(true);
    var c = contactCols(sh);
    var row = [];
    for (var i = 0; i < sh.getLastColumn(); i++) row.push("");
    var put = function (t, v) { if (c[t] >= 0) row[c[t]] = v; };
    put("접수일시", Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm:ss")); put("접수번호", no); put("종류", type);
    put("관련 상품", product); put("이름", name); put("연락처", contact); put("주문번호", orderNo); put("내용", msg);
    put("처리상태", "새 문의"); put("비밀번호", pwHash(no, String(b.pw)));
    sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }

  var lines = ["💬 EV 공작소 새 의견 · 문의", "종류: " + type];
  if (product) lines.push("관련 상품: " + product);
  if (orderNo) lines.push("주문번호: " + orderNo);
  lines.push("접수번호: " + no, "", msg.slice(0, 1500), "", "답변하기: https://azure93.github.io/#/admin");
  tgNotify(lines);
  return json({ ok: true, no: no });
}

function contactCols(sh) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  var c = {};
  CONTACT_HEAD.forEach(function (t) { c[t] = head.indexOf(t); });
  return c;
}

// 접수번호로 행 찾기 (행 번호를 알면 먼저 확인)
function findContactRow(sh, c, rowNo, no) {
  var col = c["접수번호"] + 1;
  if (rowNo >= 2 && rowNo <= sh.getLastRow() && String(sh.getRange(rowNo, col).getDisplayValue()).trim() === no) return rowNo;
  var nos = sh.getRange(1, col, sh.getLastRow(), 1).getDisplayValues();
  for (var i = nos.length - 1; i >= 1; i--) if (String(nos[i][0]).trim() === no) return i + 1;
  return 0;
}

function readContact(sh, c, rowNo) {
  var r = sh.getRange(rowNo, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var g = function (t) { return c[t] >= 0 ? String(r[c[t]] || "").trim() : ""; };
  return {
    row: rowNo, no: g("접수번호"), date: g("접수일시"), type: g("종류"), product: g("관련 상품"), name: g("이름"),
    contact: g("연락처"), orderNo: g("주문번호"), message: g("내용"), status: g("처리상태") || "새 문의",
    memo: g("관리메모"), changed: g("처리일시"), pw: g("비밀번호")
  };
}

// 문의대화 시트 → { 접수번호: [{at, from, text}] }
function threadsByNo(only) {
  var sh = threadSheet(false);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var data = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues();
  data.forEach(function (r) {
    var no = String(r[0]).trim();
    if (!no || (only && only[no] !== true)) return;
    (out[no] = out[no] || []).push({ at: String(r[1]), from: String(r[2]) === "판매자" ? "seller" : "customer", text: String(r[3]) });
  });
  return out;
}

function addThread(no, who, text) {
  var sh = threadSheet(true);
  sh.appendRow([no, now_(), who, text]);
}

// 손님 확인: 접수번호 + 비밀번호
function customerAuth(b) {
  var no = String(b.no || "").trim().toUpperCase();
  var pw = String(b.pw || "");
  if (!/^Q\d{6}-\d{6,8}$/.test(no) || !validPw(pw)) return { error: "bad_request" };
  var cache = CacheService.getScriptCache();
  var fk = "ctf_" + no;
  var fails = Number(cache.get(fk) || 0);
  if (fails >= CONTACT_PW_FAILS) return { error: "locked" };
  var sh = contactSheet(false);
  if (!sh) return { error: "not_found" };
  var c = contactCols(sh);
  var rowNo = findContactRow(sh, c, 0, no);
  var item = rowNo ? readContact(sh, c, rowNo) : null;
  if (!item || !item.pw || item.pw !== pwHash(no, pw)) {
    cache.put(fk, String(fails + 1), 900);
    Utilities.sleep(500);
    return { error: item ? "auth" : "not_found" };
  }
  cache.remove(fk);
  return { sh: sh, c: c, row: rowNo, item: item };
}

function publicItem(it) {
  return { no: it.no, date: it.date, type: it.type, product: it.product, orderNo: it.orderNo, message: it.message, status: it.status };
}

function contactView(b) {
  var a = customerAuth(b);
  if (a.error) return json({ ok: false, error: a.error });
  var only = {}; only[a.item.no] = true;
  return json({ ok: true, item: publicItem(a.item), thread: threadsByNo(only)[a.item.no] || [] });
}

function contactFollow(b) {
  var text = cellText(b.text, 2000);
  if (text.replace(/\s/g, "").length < 2) return json({ ok: false, error: "bad_request" });
  var a = customerAuth(b);
  if (a.error) return json({ ok: false, error: a.error });
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get("ct_n") || 0);
  if (n >= 30) return json({ ok: false, error: "rate" });
  cache.put("ct_n", String(n + 1), 600);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    addThread(a.item.no, "손님", text);
    a.sh.getRange(a.row, a.c["처리상태"] + 1).setValue("새 문의");
  } finally {
    lock.releaseLock();
  }
  tgNotify(["💬 문의에 손님 글이 추가됐어요", "접수번호: " + a.item.no + " (" + a.item.type + ")", "", text.slice(0, 1500), "", "답변하기: https://azure93.github.io/#/admin"]);
  var only = {}; only[a.item.no] = true;
  return json({ ok: true, thread: threadsByNo(only)[a.item.no] || [] });
}

// 이 기기에 저장된 문의들의 답변 여부를 한 번에 확인 (최대 10건)
function contactCheck(b) {
  var list = (b.items || []).slice(0, 10);
  var sh = contactSheet(false);
  if (!sh || !list.length) return json({ ok: true, items: [] });
  var c = contactCols(sh);
  var only = {}, rows = {};
  var data = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  for (var i = 1; i < data.length; i++) rows[String(data[i][c["접수번호"]]).trim()] = data[i];
  var out = [];
  list.forEach(function (x) {
    var no = String(x.no || "").trim().toUpperCase(), r = rows[no];
    if (!r || c["비밀번호"] < 0 || String(r[c["비밀번호"]]) !== pwHash(no, String(x.pw || ""))) return;
    only[no] = true;
    out.push({ no: no, status: String(r[c["처리상태"]] || "새 문의") });
  });
  var th = threadsByNo(only);
  out.forEach(function (o) {
    var t = th[o.no] || [];
    o.replies = t.filter(function (m) { return m.from === "seller"; }).length;
    o.last = t.length ? t[t.length - 1].from : "";
  });
  return json({ ok: true, items: out });
}

function adminContacts() {
  var sh = contactSheet(false);
  if (!sh || sh.getLastRow() < 2) return json({ ok: true, items: [] });
  var c = contactCols(sh);
  var data = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  var th = threadsByNo(null);
  var out = [];
  for (var i = data.length - 1; i >= 1 && out.length < ADMIN_MAX; i--) {
    var r = data[i];
    var g = function (t) { return c[t] >= 0 ? String(r[c[t]] || "").trim() : ""; };
    if (!g("접수번호")) continue;
    out.push({
      row: i + 1, no: g("접수번호"), date: g("접수일시"), type: g("종류"), product: g("관련 상품"), name: g("이름"),
      contact: g("연락처"), orderNo: g("주문번호"), message: g("내용"), status: g("처리상태") || "새 문의", memo: g("관리메모"),
      changed: g("처리일시"), web: !!g("비밀번호"), thread: th[g("접수번호")] || []
    });
  }
  return json({ ok: true, items: out });
}

function adminContactUpdate(b) {
  var no = String(b.no || "").trim(), status = String(b.status || "");
  if (!no || CONTACT_STATUSES.indexOf(status) === -1) return json({ ok: false, error: "bad_request" });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = contactSheet(false);
    if (!sh) return json({ ok: false, error: "not_found" });
    var c = contactCols(sh);
    var rowNo = findContactRow(sh, c, Number(b.row) || 0, no);
    if (!rowNo) return json({ ok: false, error: "not_found" });
    var old = String(sh.getRange(rowNo, c["처리상태"] + 1).getDisplayValue()).trim();
    sh.getRange(rowNo, c["처리상태"] + 1).setValue(status);
    sh.getRange(rowNo, c["관리메모"] + 1).setValue(cellText(b.memo, 500));
    var changed = "";
    if (old !== status) {
      changed = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm") + " " + status;
      sh.getRange(rowNo, c["처리일시"] + 1).setValue(changed);
    }
    return json({ ok: true, row: rowNo, changed: changed });
  } finally {
    lock.releaseLock();
  }
}

// 판매자 답변: 문의대화에 한 줄 추가하고 처리상태를 '답변 완료'로
function adminContactReply(b) {
  var no = String(b.no || "").trim();
  var text = cellText(b.text, 2000);
  if (!no || text.replace(/\s/g, "").length < 1) return json({ ok: false, error: "bad_request" });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = contactSheet(false);
    if (!sh) return json({ ok: false, error: "not_found" });
    var c = contactCols(sh);
    var rowNo = findContactRow(sh, c, Number(b.row) || 0, no);
    if (!rowNo) return json({ ok: false, error: "not_found" });
    addThread(no, "판매자", text);
    var changed = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm") + " 답변 완료";
    sh.getRange(rowNo, c["처리상태"] + 1).setValue("답변 완료");
    sh.getRange(rowNo, c["처리일시"] + 1).setValue(changed);
    var only = {}; only[no] = true;
    return json({ ok: true, row: rowNo, changed: changed, thread: threadsByNo(only)[no] || [] });
  } finally {
    lock.releaseLock();
  }
}

function adminContactDelete(b) {
  var no = String(b.no || "").trim();
  if (!no) return json({ ok: false, error: "bad_request" });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = contactSheet(false);
    if (!sh) return json({ ok: false, error: "not_found" });
    var rowNo = findContactRow(sh, contactCols(sh), Number(b.row) || 0, no);
    if (!rowNo) return json({ ok: false, error: "not_found" });
    sh.deleteRow(rowNo);
    var th = threadSheet(false);   // 대화도 함께 삭제 (아래에서부터)
    if (th && th.getLastRow() >= 2) {
      var nos = th.getRange(2, 1, th.getLastRow() - 1, 1).getDisplayValues();
      for (var i = nos.length - 1; i >= 0; i--) if (String(nos[i][0]).trim() === no) th.deleteRow(i + 2);
    }
    return json({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
