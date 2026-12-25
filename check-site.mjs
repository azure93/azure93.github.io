// ============================================================
//  사이트 배포 전 검사 (GitHub Actions 에서 실행)
//  - config.js · products.js · stock.js 값이 잘못되면 배포를 멈춥니다. 기존 사이트는 그대로 유지됩니다.
//  - 통과하면 Apps Script(order-lookup.gs)가 주문을 확인할 때 쓰는 stock.json 을 만듭니다.
//  직접 확인: node check-site.mjs
// ============================================================
import fs from "node:fs";
import vm from "node:vm";

const ctx = { window: {} };
for (const f of ["config.js", "products.js", "stock.js"]) {
  try {
    vm.runInNewContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  } catch (e) {
    console.error(`\n배포를 멈췄습니다. 기존 사이트는 그대로 유지됩니다.\n- ${f}: 문법 오류 (쉼표 · 따옴표 · 괄호 확인) — ${e.message}`);
    process.exit(1);
  }
}
const W = ctx.window;
const CFG = W.SHOP_CONFIG || {}, PRODUCTS = W.PRODUCTS || [], STOCK = W.STOCK || {}, COLORS = W.COLORS || {};
const errs = [];
const bad = (m) => errs.push(m);
const warn = (m) => console.warn("주의: " + m);
const intOk = (v) => Number.isInteger(v) && v >= 0;

// ---------- config.js ----------
if (!intOk(CFG.shippingFee ?? 0)) bad("config.js: shippingFee(배송비)는 0 이상의 정수(원)여야 합니다");
if (!intOk(CFG.freeShippingOver ?? 0)) bad("config.js: freeShippingOver(무료배송 기준)는 0 이상의 정수(원)여야 합니다");
const F = CFG.form || {};
if (F.action && !/^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/formResponse$/.test(F.action)) bad("config.js: form.action 주소 형식이 잘못됐습니다");

// ---------- products.js ----------
const ids = new Set();
for (const p of PRODUCTS) {
  if (!p.id || ids.has(p.id)) bad(`products.js: 상품 id 가 없거나 겹칩니다: ${p.id}`);
  ids.add(p.id);
  if (!intOk(p.price)) bad(`products.js: "${p.id}" 의 price 는 0 이상의 정수여야 합니다`);
  for (const o of p.options || []) {
    if (!o.name || !Array.isArray(o.choices) || !o.choices.length) bad(`products.js: "${p.id}" 의 옵션 이름이나 선택지가 비어 있습니다`);
    for (const c of o.choices || []) {
      if (!c.label) bad(`products.js: "${p.id}" ${o.name} 에 label 이 없는 선택지가 있습니다`);
      if (c.add !== undefined && !Number.isInteger(c.add)) bad(`products.js: "${p.id}" ${o.name} "${c.label}" 의 add 는 정수여야 합니다`);
    }
  }
}

// ---------- stock.js ----------
const labels = new Set(PRODUCTS.flatMap((p) => (p.options || []).flatMap((o) => (o.choices || []).map((c) => c.label))));
const colors = (map, where) => {
  for (const [k, v] of Object.entries(map || {})) {
    if (v !== 0 && v !== 1) bad(`stock.js: ${where} "${k}" 값은 1(있음) 또는 0(없음)이어야 합니다`);
    if (!labels.has(k)) warn(`stock.js: ${where} "${k}" 은(는) products.js 에 없는 선택지입니다 (글자가 똑같은지 확인)`);
  }
};
colors(COLORS, "옵션");
for (const [id, s] of Object.entries(STOCK)) {
  if (!ids.has(id)) warn(`stock.js: "${id}" 은(는) products.js 에 없는 상품입니다`);
  if (!s || typeof s !== "object") { bad(`stock.js: "${id}" 값이 잘못됐습니다`); continue; }
  if (s.qty !== undefined) {
    if (!intOk(s.qty)) bad(`stock.js: "${id}" 의 qty 는 0 이상의 정수여야 합니다 (지금: ${JSON.stringify(s.qty)})`);
    const okDate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s.since || "") && !Number.isNaN(Date.parse(String(s.since).replace(" ", "T") + ":00+09:00"));
    if (!okDate) bad(`stock.js: "${id}" 의 since 는 "2026-12-25 18:00" 형식이어야 합니다 (지금: ${JSON.stringify(s.since)})`);
  }
  colors(s.colors, `"${id}" 옵션`);
}

if (errs.length) {
  console.error("\n배포를 멈췄습니다. 기존 사이트는 그대로 유지됩니다.\n- " + errs.join("\n- "));
  process.exit(1);
}

// ---------- stock.json (Apps Script 주문 확인용, 개인정보 없음) ----------
fs.writeFileSync("stock.json", JSON.stringify({
  generated: new Date().toISOString(),
  stock: STOCK,
  colors: COLORS,
  products: PRODUCTS.map((p) => ({
    id: p.id, name: p.name, oldNames: p.oldNames || [], hidden: !!p.hidden, soldOut: !!p.soldOut,
    options: (p.options || []).map((o) => ({ name: o.name, choices: (o.choices || []).map((c) => c.label) }))
  })),
  form: { action: F.action || "" }
}));
console.log("검사 통과 — stock.json 을 만들었습니다");
