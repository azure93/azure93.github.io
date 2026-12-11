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
 * - POST {mode:"admin_list", key}  : 관리자 주문 목록 (비밀번호 필요)
 * - POST {mode:"admin_update", key, row, no, status, carrier, tracking, memo} : 관리자 상태 저장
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

var STATUS_LIST = ["주문 접수", "주문확인", "입금확인", "택배발송", "주문 취소"];
var ADMIN_COLS = ["처리상태", "택배사", "송장번호", "관리메모", "상태변경일시"];

// ---------------------------------------------------------------- GET
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.mode === "hit") return logHit(p);
    if (p.mode === "stock") return stockSold();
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

  if (!checkKey(body.key)) {
    Utilities.sleep(800);   // 비밀번호 대입 시도를 느리게
    return json({ ok: false, error: "auth" });
  }
  if (body.mode === "admin_list") return adminList();
  if (body.mode === "admin_update") return adminUpdate(body);
  if (body.mode === "admin_ping") return json({ ok: true });
  if (body.mode === "admin_stats") return adminStats(body);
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
