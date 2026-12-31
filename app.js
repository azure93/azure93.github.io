(function () {
  "use strict";

  const CFG = window.SHOP_CONFIG || {};
  const PRODUCTS = (window.PRODUCTS || []).filter((p) => !p.hidden);   // hidden: true 인 상품은 사이트에서 숨김
  const GUIDES = window.GUIDES || [];
  const app = document.getElementById("app");

  const CART_KEY = "shop_cart_v1";
  const ORDERS_KEY = "shop_orders_v1";
  const LAST_KEY = "shop_last_order_v1";
  const STATUS_STEPS = ["주문 접수", "주문확인", "입금확인", "택배발송"];   // 주문 진행 단계 (order-lookup.gs 의 STATUS_LIST 와 같게)

  // ---------- 공통 유틸 ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $all = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  const nl2br = (s) => esc(s).replace(/\n/g, "<br>");
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const findProduct = (id) => PRODUCTS.find((p) => p.id === id) || null;
  const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;

  const store = {
    get(key, def) {
      try {
        const v = JSON.parse(localStorage.getItem(key));
        return v == null ? def : v;
      } catch (e) {
        return def;
      }
    },
    set(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
  };

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  }

  function imgTag(src, alt) {
    if (!src) return '<span class="ph">NO IMAGE</span>';
    return `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
  }

  function formatPhone(s) {
    const d = digits(s);
    if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, "$1-$2-$3");
    if (d.length === 10) return d.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3");
    return s;
  }

  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString("ko-KR", {
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
      });
    } catch (e) {
      return "";
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("복사했어요");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast("복사했어요"); } catch (_) { toast("복사에 실패했어요"); }
      ta.remove();
    }
  }

  // ---------- 재고 (stock.js) ----------
  const STOCK = window.STOCK || {};
  const STOCK_MSG = window.STOCK_MESSAGE || "현재 재고가 없습니다.\n빠른 시일 내에 재고를 확인하겠습니다.";
  const STOCK_URL = CFG.stockUrl || CFG.lookupUrl || "";
  // 옵션(색상) 재고 (stock.js 의 COLORS): 0 이면 그 선택지를 품절로. 상품별 colors 가 공통 COLORS 보다 우선
  const COLORS = window.COLORS || {};
  PRODUCTS.forEach((p) => (p.options || []).forEach((o) => (o.choices || []).forEach((c) => {
    const own = STOCK[p.id] && STOCK[p.id].colors ? STOCK[p.id].colors[c.label] : undefined;
    if ((own !== undefined ? own : COLORS[c.label]) === 0) c.soldOut = true;
  })));
  let serverOrders = null;   // 시트에서 받은 주문 [{t, items:[[상품명, 수량]]}]
  let serverAt = 0;          // 시트 값을 받은 시각 (이후 이 브라우저 주문은 따로 더함)

  // "2026-12-02 13:00" → 한국 시간 기준 ms
  function sinceMs(s) {
    const m = String(s || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (!m) return 0;
    const p2 = (n) => String(n).padStart(2, "0");
    const t = Date.parse(`${m[1]}-${p2(m[2])}-${p2(m[3])}T${p2(m[4] || 0)}:${m[5] || "00"}:00+09:00`);
    return isNaN(t) ? 0 : t;
  }

  // 이 브라우저에 저장된 주문 중 from 이후 수량
  function localSold(pid, from) {
    return store.get(ORDERS_KEY, []).reduce((a, o) => {
      if (!o.lines || !(Date.parse(o.at) >= from)) return a;
      return a + o.lines.filter((l) => l.pid === pid).reduce((x, l) => x + (l.qty || 0), 0);
    }, 0);
  }

  // 남은 재고 (재고 관리 안 하는 상품은 Infinity)
  function stockLeft(pid) {
    const st = STOCK[pid];
    if (!st || typeof st.qty !== "number") return Infinity;
    const p = findProduct(pid);
    const from = sinceMs(st.since);
    let sold;
    if (serverOrders) {
      sold = serverOrders.reduce((a, o) => {
        if (o.t < from) return a;
        const names = p ? [p.name].concat(p.oldNames || []) : [];
        return a + o.items.filter((it) => names.indexOf(it[0]) !== -1).reduce((x, it) => x + (Number(it[1]) || 0), 0);
      }, 0) + localSold(pid, Math.max(from, serverAt));
    } else {
      sold = localSold(pid, from);
    }
    return Math.max(0, st.qty - sold);
  }

  const isSoldOut = (p) => !!p.soldOut || stockLeft(p.id) <= 0 ||
    (p.options || []).some((o) => o.choices.length > 0 && o.choices.every((c) => c.soldOut));   // 한 옵션의 선택지가 모두 품절
  // 장바구니에 담긴 옵션이 그 사이 품절됐는지
  const selSoldOut = (l) => (l.p.options || []).some((o) => { const c = o.choices.find((x) => x.label === l.c.sel[o.name]); return !!(c && c.soldOut); });

  // 시트에서 판매 수량 받기 (lookupUrl 이 있을 때만)
  async function fetchStock() {
    if (!STOCK_URL || !Object.keys(STOCK).length) return false;
    try {
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : 0;
      const url = STOCK_URL + (STOCK_URL.indexOf("?") === -1 ? "?" : "&") + "mode=stock&_=" + Date.now();
      const d = await fetch(url, ctl ? { signal: ctl.signal } : {}).then((r) => r.json());
      if (timer) clearTimeout(timer);
      if (!d || !d.ok || !Array.isArray(d.orders)) return false;
      serverOrders = d.orders;
      serverAt = Date.now();
      return true;
    } catch (e) {
      return false;
    }
  }

  // 장바구니 상품별 수량 합계가 재고를 넘는지
  function stockProblems(lines) {
    const need = {};
    lines.forEach((l) => { need[l.p.id] = (need[l.p.id] || 0) + l.c.qty; });
    return Object.keys(need)
      .map((pid) => ({ p: findProduct(pid), need: need[pid], left: isSoldOut(findProduct(pid)) || lines.some((l) => l.p.id === pid && selSoldOut(l)) ? 0 : stockLeft(pid) }))
      .filter((x) => x.need > x.left);
  }

  function stockLine(p) {
    if (p.soldOut) return "";
    const left = stockLeft(p.id);
    if (left === Infinity) return "";
    // 남은 수량은 보여 주지 않음 (품절일 때만 '품절' 표시)
    return "";
  }

  function stepper(val) {
    return `<div class="stepper"><button type="button" data-d="-1" aria-label="감소">−</button><span>${val}</span><button type="button" data-d="1" aria-label="증가">+</button></div>`;
  }

  function bindStepper(el, onChange, maxFn) {
    const span = el.querySelector("span");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const max = Math.max(1, Math.min(99, maxFn ? maxFn() : 99));
      const want = Number(span.textContent) + Number(b.dataset.d);
      if (want > max && Number(b.dataset.d) > 0) { toast("지금 주문할 수 있는 수량을 넘었어요"); return; }
      const v = Math.max(1, Math.min(max, want));
      span.textContent = v;
      onChange(v);
    });
  }

  // ---------- 구매 전 유의사항 (면책 안내) ----------
  const DISC = CFG.disclaimer || null;

  function disclaimerLine() {
    if (!DISC || !DISC.short) return "";
    return `<div class="disc-line"><span>⚠️</span><p>${esc(DISC.short)} <a href="#/notice">자세히 보기</a></p></div>`;
  }

  function disclaimerList() {
    return `<ol class="disc-list">${(DISC.items || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
  }

  function renderNotice() {
    if (!DISC) { renderHome(); return; }
    app.innerHTML = `<div class="wrap narrow">
      <h1>${esc(DISC.title || "구매 전 유의사항")}</h1>
      <div class="box disc-box">${disclaimerList()}</div>
      <a class="btn ghost block mt24" href="#/">상품 보러 가기</a>
    </div>`;
  }

  // ---------- 개인정보 처리방침 ----------
  function renderPrivacy() {
    const P = CFG.privacyPolicy;
    if (!P) { renderHome(); return; }
    app.innerHTML = `<div class="wrap narrow">
      <h1>개인정보 처리방침</h1>
      <p class="muted">시행일 ${esc(P.date)}</p>
      ${P.sections.map((s) => `<div class="box"><div class="box-title">${esc(s.title)}</div><ul class="pv-list">${s.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}
      <a class="btn ghost block mt24" href="#/contact">의견 · 문의 보내기</a>
    </div>`;
  }

  // ---------- 장바구니 ----------
  let cart = store.get(CART_KEY, []).filter((c) => findProduct(c.pid));

  function saveCart() {
    store.set(CART_KEY, cart);
    updateBadge();
  }

  function updateBadge() {
    const n = cart.reduce((a, c) => a + c.qty, 0);
    const el = $("#cartCount");
    el.textContent = n;
    el.classList.toggle("zero", n === 0);
  }

  function unitPrice(p, sel) {
    let total = p.price;
    (p.options || []).forEach((o) => {
      const c = o.choices.find((x) => x.label === sel[o.name]);
      if (c) total += c.add || 0;
    });
    return total;
  }

  const hasExtraCost = (p) => (p.options || []).some((o) => o.choices.some((c) => (c.add || 0) > 0));
  const optText = (sel) => Object.keys(sel).map((k) => k + ": " + sel[k]).join(" / ");

  function addToCart(p, sel, qty) {
    const ordered = {};
    (p.options || []).forEach((o) => { ordered[o.name] = sel[o.name]; });
    const key = p.id + "|" + Object.keys(ordered).map((k) => k + "=" + ordered[k]).join("&");
    const found = cart.find((c) => c.key === key);
    if (found) found.qty = Math.min(99, found.qty + qty);
    else cart.push({ key, pid: p.id, sel: ordered, qty });
    saveCart();
  }

  function cartLines() {
    return cart
      .map((c) => {
        const p = findProduct(c.pid);
        if (!p) return null;
        const unit = unitPrice(p, c.sel);
        return { c, p, unit, sub: unit * c.qty };
      })
      .filter(Boolean);
  }

  function totals(lines) {
    const sub = lines.reduce((a, l) => a + l.sub, 0);
    let ship = lines.length ? CFG.shippingFee || 0 : 0;
    if (CFG.freeShippingOver && sub >= CFG.freeShippingOver) ship = 0;
    return { sub, ship, total: sub + ship };
  }

  function summaryBox(t) {
    return `<div class="summary">
      ${row("상품 금액", won(t.sub))}
      ${row(CFG.shippingCarrier ? `배송비 (${esc(CFG.shippingCarrier)})` : "배송비", t.ship ? won(t.ship) : "무료")}
      <div class="row total"><span>총 결제금액</span><b>${won(t.total)}</b></div>
      ${CFG.freeShippingOver ? `<p class="muted small">${won(CFG.freeShippingOver)} 이상 구매 시 무료배송</p>` : ""}
      ${CFG.shippingPolicy ? `<p class="muted small">🚚 ${nl2br(CFG.shippingPolicy)}</p>` : ""}
    </div>`;
  }

  // ---------- 화면: 홈 ----------
  // 첫 화면 대표 상품 소개 (config.js 의 featured)
  function featuredHtml() {
    const f = CFG.featured;
    if (!f || !f.product) return "";
    const p = findProduct(f.product);
    if (!p) return "";
    const alt = f.alt ? findProduct(f.alt) : null;
    const vid = youtubeId(f.video || "");
    const media = vid
      ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="${esc(p.name)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
      : imgTag(f.image || (p.images && p.images[0]), p.name);
    return `<section class="feature">
      <div class="feature-media">${media}</div>
      <div class="feature-body">
        ${f.label ? `<span class="feature-label">${esc(f.label)}</span>` : ""}
        <h2>${esc(f.title || p.name)}</h2>
        ${f.sub ? `<p class="feature-sub">${nl2br(f.sub)}</p>` : ""}
        ${(f.points || []).length ? `<ul class="feature-points">${f.points.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
        <div class="feature-price">${esc(p.name)} <b>${won(p.price)}</b>${alt ? ` · ${esc(alt.name)} <b>${won(alt.price)}</b>` : ""}</div>
        <div class="feature-btns">
          <a class="btn" href="#/product/${encodeURIComponent(p.id)}">${esc(f.button || "자세히 보기")}</a>
          ${alt ? `<a class="btn ghost" href="#/product/${encodeURIComponent(alt.id)}">${esc(f.altButton || alt.name)}</a>` : ""}
        </div>
      </div>
    </section>`;
  }

  // 첫 화면 '무료로 받기' (config.js 의 freebies)
  function freebiesHtml() {
    const list = (CFG.freebies || []).filter((x) => x && x.guide);
    if (!list.length) return "";
    return `<div class="section-head"><h2>${esc(CFG.freebiesTitle || "무료로 받기")}</h2></div>
      <div class="free-grid">${list.map((x) => `
        <a class="free-card" href="#/guide/${encodeURIComponent(x.guide)}">
          ${x.icon ? `<span class="free-icon">${esc(x.icon)}</span>` : ""}
          <span class="free-text"><b>${esc(x.title || "")}</b><span>${nl2br(x.text || "")}</span></span>
          <span class="free-go">→</span>
        </a>`).join("")}</div>`;
  }

  // 설명서 아래 '관련 제품' 카드
  function relatedHtml(list, title) {
    if (!list.length) return "";
    return `<div class="box rel-box"><div class="box-title">${esc(title)}</div>${list.map((p) => `
      <a class="rel-card" href="#/product/${encodeURIComponent(p.id)}">
        <span class="rel-thumb">${imgTag(p.images && p.images[0], p.name)}</span>
        <span class="rel-text"><b>${esc(p.name)}</b>${p.subtitle ? `<small>${esc(p.subtitle)}</small>` : ""}<em>${won(p.price)}</em></span>
        <span class="rel-go">보기 →</span>
      </a>`).join("")}</div>`;
  }

  function renderHome() {
    const cards = PRODUCTS.map((p) => `
      <a class="card" href="#/product/${encodeURIComponent(p.id)}">
        <div class="thumb${p.thumb ? " fit" : ""}">
          ${imgTag(p.thumb || (p.images && p.images[0]), p.name)}
          ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ""}
          ${isSoldOut(p) ? '<span class="soldout">품절</span>' : ""}
        </div>
        <div class="card-body">
          <h3>${esc(p.name)}</h3>
          ${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ""}
          <p class="price">${won(p.price)}${hasExtraCost(p) ? " <small>부터</small>" : ""}</p>
        </div>
      </a>`).join("");

    app.innerHTML = `
      <section class="hero">
        <div class="hero-inner${CFG.heroImage ? " has-img" : ""}">
          <div class="hero-text">
            ${CFG.logoImage ? `<img class="hero-logo" src="${esc(CFG.logoImage)}" alt="" data-hide-on-error>` : ""}
            ${CFG.heroText ? `<span class="eyebrow">${esc(CFG.heroText)}</span>` : ""}
            <h1>${nl2br(CFG.tagline || "")}</h1>
            ${CFG.heroSub ? `<p>${nl2br(CFG.heroSub)}</p>` : ""}
          </div>
          ${CFG.heroImage ? `<img class="hero-img" src="${esc(CFG.heroImage)}" alt="${esc(CFG.heroImageAlt || "")}" data-hide-on-error>` : ""}
        </div>
      </section>
      <div class="wrap">
        ${CFG.homeNotice ? `<div class="notice">${nl2br(CFG.homeNotice)}</div>` : ""}
        ${featuredHtml()}
        <div class="section-head"><h2>제품</h2><span>${PRODUCTS.length}개</span></div>
        <div class="grid">${cards || '<p class="muted">등록된 상품이 없습니다.</p>'}</div>
        ${freebiesHtml()}
      </div>`;
  }

  // ---------- 화면: 상품 상세 ----------
  function renderProduct(id) {
    const p = findProduct(id);
    if (!p) {
      app.innerHTML = `<div class="wrap empty"><p>상품을 찾을 수 없어요.</p><a class="btn" href="#/">상품 목록으로</a></div>`;
      return;
    }
    const sel = {};
    let qty = 1;
    const imgs = p.images || [];
    const options = p.options || [];

    const optHtml = options.map((o, oi) => {
      const withImg = o.choices.some((c) => c.image);
      return `<div class="opt" data-oi="${oi}">
        <div class="opt-name">${esc(o.name)} <span class="opt-picked" id="picked${oi}"></span></div>
        <div class="choices${withImg ? " img-choices" : ""}">
          ${o.choices.map((c, ci) => `
            <button type="button" class="choice" data-oi="${oi}" data-ci="${ci}"${c.soldOut ? " disabled" : ""}>
              ${withImg ? `<span class="choice-img">${imgTag(c.image, c.label)}</span>` : ""}
              <span class="choice-label">${esc(c.label)}${c.add ? ` (+${won(c.add)})` : ""}${c.soldOut ? " · 품절" : ""}</span>
            </button>`).join("")}
        </div>
        <div class="err">옵션을 선택해주세요</div>
      </div>`;
    }).join("");

    const hasMore = (p.details && p.details.length) || (p.descImages && p.descImages.length);
    const videos = (p.videos || []).map(videoTag).filter(Boolean);
    const guides = GUIDES.filter((g) => (g.products || []).indexOf(p.id) !== -1);
    const guideLinks = guides.length
      ? `<div class="guide-links">${guides.map((g) => `<a class="guide-link" href="#/guide/${encodeURIComponent(g.id)}"><span>📘</span>${esc(g.title)}<i>→</i></a>`).join("")}</div>`
      : "";

    app.innerHTML = `<div class="wrap">
      <a class="back" href="#/">← 상품 목록</a>
      <div class="detail">
        <div class="gallery">
          <div class="main-img" id="mainImg">${imgTag(imgs[0], p.name)}</div>
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((s, i) => `<button type="button" class="tb${i === 0 ? " on" : ""}" data-src="${esc(s)}">${imgTag(s, p.name)}</button>`).join("")}</div>` : ""}
        </div>
        <div class="info">
          ${isSoldOut(p) ? '<span class="badge inline soldout-badge">품절</span>' : p.badge ? `<span class="badge inline">${esc(p.badge)}</span>` : ""}
          <h1>${esc(p.name)}</h1>
          ${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ""}
          <p class="detail-price" id="price">${won(p.price)}</p>
          ${CFG.shippingFee ? `<p class="ship-note">배송비 ${won(CFG.shippingFee)}${CFG.shippingCarrier ? " · " + esc(CFG.shippingCarrier) : ""} (주문당 1회)</p>` : ""}
          ${CFG.shippingPolicy ? `<div class="ship-policy"><span>🚚</span><p>${nl2br(CFG.shippingPolicy)}</p></div>` : ""}
          ${p.description ? `<p class="desc">${nl2br(p.description)}</p>` : ""}
          ${p.notice ? `<div class="notice">${nl2br(p.notice)}</div>` : ""}
          ${guideLinks}
          ${optHtml}
          ${isSoldOut(p) ? `<div class="notice soldout-notice"><b>품절</b><br>${nl2br(STOCK_MSG)}</div>` : `
          <div class="qty-row"><span>수량</span>${stepper(1)}</div>
          ${stockLine(p)}
          <div class="sum-row"><span>합계</span><b id="sum">${won(p.price)}</b></div>`}
          ${isSoldOut(p)
            ? '<button class="btn block" disabled>품절</button>'
            : '<div class="btn-row"><button type="button" class="btn ghost" id="addCart">장바구니 담기</button><button type="button" class="btn" id="buyNow">바로 구매</button></div>'}
          ${disclaimerLine()}
          <a class="ask-link" href="#/contact/${encodeURIComponent(p.id)}">💬 이 상품 문의하기</a>
        </div>
      </div>
      ${videos.length ? `<section class="more"><h2>동영상</h2><div class="videos">${videos.join("")}</div></section>` : ""}
      ${hasMore ? `<section class="more"><h2>상세 정보</h2>
        ${p.details && p.details.length ? `<ul class="details">${p.details.map((d) => String(d).charAt(0) === "!" ? `<li class="em">⚠️ <b>${esc(String(d).slice(1))}</b></li>` : `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
        ${(p.descImages || []).map((s) => `<div class="desc-img">${imgTag(s, p.name)}</div>`).join("")}
      </section>` : ""}
    </div>`;

    const mainImg = $("#mainImg");
    const setMain = (src) => {
      mainImg.innerHTML = imgTag(src, p.name);
      $all(".tb").forEach((t) => t.classList.toggle("on", t.dataset.src === src));
    };
    $all(".tb").forEach((t) => t.addEventListener("click", () => setMain(t.dataset.src)));

    const refresh = () => {
      const u = unitPrice(p, sel);
      $("#price").textContent = won(u);
      $("#sum").textContent = won(u * qty);
    };

    $all(".choice").forEach((b) => b.addEventListener("click", () => {
      const oi = Number(b.dataset.oi);
      const o = options[oi];
      const c = o.choices[Number(b.dataset.ci)];
      sel[o.name] = c.label;
      $all(`.choice[data-oi="${oi}"]`).forEach((x) => x.classList.toggle("on", x === b));
      $("#picked" + oi).textContent = c.label;
      b.closest(".opt").classList.remove("need");
      if (c.image) setMain(c.image);
      refresh();
    }));

    // 이미 장바구니에 담긴 수량을 빼고 더 담을 수 있는 수량
    const canAdd = () => stockLeft(p.id) - cart.filter((c) => c.pid === p.id).reduce((a, c) => a + c.qty, 0);
    const qtyStepper = $(".qty-row .stepper");
    if (qtyStepper) bindStepper(qtyStepper, (v) => { qty = v; refresh(); }, () => stockLeft(p.id));

    const validate = () => {
      const missing = options.map((o, i) => (sel[o.name] ? -1 : i)).filter((i) => i >= 0);
      missing.forEach((i) => $(`.opt[data-oi="${i}"]`).classList.add("need"));
      if (missing.length) {
        toast("옵션을 모두 선택해주세요");
        $(`.opt[data-oi="${missing[0]}"]`).scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      if (isSoldOut(p)) { toast("품절된 상품입니다"); return false; }
      const room = canAdd();
      if (qty > room) {
        toast(room > 0 ? "지금 주문할 수 있는 수량을 넘었어요. 수량을 줄여 주세요" : "주문할 수 있는 수량을 이미 장바구니에 모두 담았어요");
        return false;
      }
      return true;
    };

    const addBtn = $("#addCart");
    const buyBtn = $("#buyNow");
    if (addBtn) addBtn.addEventListener("click", () => {
      if (!validate()) return;
      addToCart(p, sel, qty);
      toast("장바구니에 담았어요");
    });
    if (buyBtn) buyBtn.addEventListener("click", () => {
      if (!validate()) return;
      addToCart(p, sel, qty);
      location.hash = "#/checkout";
    });
  }

  // ---------- 화면: 설명서 ----------
  function youtubeId(url) {
    const m = String(url || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : "";
  }

  function stepText(text) {
    const t = String(text || "");
    const i = t.indexOf("\n");
    if (i === -1) return `<p>${esc(t)}</p>`;
    return `<p class="gs-title">${esc(t.slice(0, i))}</p><p>${nl2br(t.slice(i + 1))}</p>`;
  }

  // ---------- 펌웨어 웹 설치 (ESP Web Tools) ----------
  const ESP_WEB_TOOLS = "https://unpkg.com/esp-web-tools@10/dist/web/install-button.js?module";

  function loadEspWebTools() {
    if (loadEspWebTools.done) return;
    loadEspWebTools.done = true;
    const sc = document.createElement("script");
    sc.type = "module";
    sc.src = ESP_WEB_TOOLS;
    document.head.appendChild(sc);
  }

  function flasherHtml(f) {
    const serialOk = "serial" in navigator;
    return `<div class="flasher">
      <div class="fl-head">
        <div><b>${esc(f.name || "펌웨어")}</b><span class="fl-meta">빌드 ${esc(f.build || "")}</span></div>
        ${f.size ? `<span class="fl-size">${esc(f.size)}</span>` : ""}
      </div>
      <div class="fl-grid">
        <div class="fl-box">
          <div class="fl-title"><span class="fl-no">USB</span>기기를 연결해 바로 설치</div>
          <p>PC의 <b>Chrome</b> 또는 <b>Edge</b>에서 USB-C 케이블로 연결해 설치합니다. 처음 설치, 고장 복구에 씁니다.</p>
          <esp-web-install-button manifest="${esc(f.manifest)}">
            <button slot="activate" class="btn block" type="button">기기 연결하고 설치</button>
            <div slot="unsupported" class="fl-warn">이 브라우저는 USB 설치를 지원하지 않습니다. PC의 Chrome 또는 Edge에서 이 페이지를 열어 주세요. (휴대폰·Safari·Firefox 불가)</div>
            <div slot="not-allowed" class="fl-warn">USB 설치는 https 주소에서만 됩니다. azure93.github.io 주소로 열어 주세요.</div>
          </esp-web-install-button>
          ${serialOk ? "" : '<p class="fl-note">지금 브라우저에서는 USB 설치 버튼이 나오지 않습니다. PC의 Chrome·Edge에서 열어 주세요.</p>'}
        </div>
        <div class="fl-box">
          <div class="fl-title"><span class="fl-no">OTA</span>펌웨어 파일만 받기</div>
          <p>기기 설정 화면의 <b>펌웨어 업데이트(OTA)</b>에 올릴 파일입니다. 휴대폰에서도 받을 수 있습니다.</p>
          <a class="btn ghost block" href="${esc(f.firmware)}" download="${esc(f.downloadName || "firmware.bin")}">펌웨어 다운로드 (.bin)</a>
          ${f.sha256 ? `<p class="fl-hash">SHA-256 <code>${esc(f.sha256)}</code></p>` : ""}
        </div>
      </div>
    </div>`;
  }

  // 단계 목록 (묶음마다 1번부터 번호)
  function stepsHtml(steps) {
    if (!steps.length) return "";
    return `<ol class="guide-steps">${steps.map((st, i) => `
      <li>
        <div class="gs-no">${i + 1}</div>
        <div class="gs-body">
          ${stepText(st.text)}
          ${st.link && st.link.href ? `<a class="gs-link" href="${esc(st.link.href)}"${linkAttrs(st.link.href)}>${esc(st.link.text || "바로가기")} →</a>` : ""}
          ${stepImages(st, i)}
          ${stepVideos(st)}
          ${stepSounds(st)}
        </div>
      </li>`).join("")}</ol>`;
  }

  function renderGuideList() {
    app.innerHTML = `<div class="wrap">
      <h1>설명서</h1>
      <p class="muted">제품 장착 방법과 사용법을 확인하세요.</p>
      ${GUIDES.length ? `<div class="guide-grid">
        ${GUIDES.map((g, i) => `
          <a class="guide-card" href="#/guide/${encodeURIComponent(g.id)}">
            <div class="guide-cover">${g.cover ? imgTag(g.cover, g.title) : `<span class="guide-no">${String(i + 1).padStart(2, "0")}</span>`}</div>
            <div class="guide-body">
              <h3>${esc(g.title)}</h3>
              ${g.summary ? `<p class="muted small">${esc(g.summary)}</p>` : ""}
              <div class="guide-meta">
                <span>${(g.steps || []).length + (g.stepSets || []).reduce((n, x) => n + (x.steps || []).length, 0)}단계</span>
                ${g.video ? "<span>영상</span>" : ""}
                ${g.pdf ? "<span>PDF</span>" : ""}
              </div>
            </div>
          </a>`).join("")}
      </div>` : '<p class="muted">등록된 설명서가 없어요.</p>'}
    </div>`;
  }

  // 예전 설명서 주소(s3xy-...)로 들어와도 바뀐 설명서로 연결 (릴리스 노트·앱에 남은 옛 링크 대비)
  const GUIDE_ALIAS = { "s3xy-shifter-bridge-firmware": "evg-shifter-firmware", "s3xy-overlay-usage": "evg-overlay-usage" };
  function findGuide(id) {
    return GUIDES.find((x) => x.id === id) ||
      GUIDES.find((x) => x.id === (GUIDE_ALIAS[id] || String(id).replace(/^s3xy-/, "evg-")));
  }

  // 설명서 상자(sections) 글 안의 http(s) 주소를 눌러서 열 수 있는 링크로
  function linkify(s) {
    return esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}"${linkAttrs(u)}>${u}</a>`);
  }

  function renderGuide(id, anchor) {
    const g = findGuide(id);
    if (!g) { renderGuideList(); return; }
    const vid = youtubeId(g.video);
    const related = (g.products || []).map(findProduct).filter(Boolean);
    const sectionsHtml = (g.sections || []).map((sec) => `
        <div class="box">
          <div class="box-title">${esc(sec.title || "")}</div>
          <div class="kv">${(sec.items || []).map((it) => {
            const i = String(it).indexOf("|");
            return i === -1
              ? `<div class="kv-row single"><span>${linkify(it)}</span></div>`
              : `<div class="kv-row"><b>${esc(String(it).slice(0, i).trim())}</b><span>${linkify(String(it).slice(i + 1).trim())}</span></div>`;
          }).join("")}</div>
        </div>`).join("");

    app.innerHTML = `<div class="wrap narrow">
      <a class="back" href="#/guide">← 설명서 목록</a>
      <h1>${esc(g.title)}</h1>
      ${g.summary ? `<p class="muted">${esc(g.summary)}</p>` : ""}
      ${[].concat(g.introImage || []).map((src) => `<div class="desc-img intro-img">${imgTag(src, g.title)}</div>`).join("")}
      ${g.notice ? `<div class="notice warn">${nl2br(g.notice)}</div>` : ""}
      ${g.flasher ? flasherHtml(g.flasher) : ""}
      ${related.length ? `<div class="chips">${related.map((p) => `<a class="chip" href="#/product/${encodeURIComponent(p.id)}">${esc(p.name)}</a>`).join("")}</div>` : ""}
      ${g.highlights && g.highlights.length ? `<div class="hl-grid">${g.highlights.map((h) => `
        <div class="hl">
          ${h.icon ? `<span class="hl-icon">${esc(h.icon)}</span>` : ""}
          <b>${esc(h.title || "")}</b>
          <p>${nl2br(h.text || "")}</p>
        </div>`).join("")}</div>` : ""}
      ${vid ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="${esc(g.title)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : ""}
      ${g.pdf ? `<a class="btn ghost block mt8" href="${esc(g.pdf)}" target="_blank" rel="noopener">PDF 설명서 열기</a>` : ""}
      ${g.parts && g.parts.length ? `<div class="box"><div class="box-title">준비물 · 구성품</div><ul class="parts">${g.parts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      ${g.sectionsFirst ? sectionsHtml : ""}
      ${g.steps && g.steps.length ? '<h2 class="steps-title">순서</h2>' + stepsHtml(g.steps) : ""}
      ${(g.stepSets || []).map((set) => `
        <section class="step-set"${set.id ? ` id="set-${esc(set.id)}"` : ""}>
          <h2 class="steps-title">${esc(set.title || "")}</h2>
          ${set.intro ? `<p class="set-intro">${nl2br(set.intro)}</p>` : ""}
          ${stepsHtml(set.steps || [])}
        </section>`).join("")}
      ${g.sectionsFirst ? "" : sectionsHtml}
      ${g.tips && g.tips.length ? `<div class="notice"><b>주의사항</b><ul class="tips">${g.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
      ${relatedHtml(related, g.relatedTitle || "이 설명서와 관련된 제품")}
      ${disclaimerLine()}
      <a class="btn ghost block mt24" href="#/guide">다른 설명서 보기</a>
    </div>`;
    if (g.flasher) loadEspWebTools();
    // #/guide/설명서id/묶음id → 그 묶음으로 스크롤
    if (anchor) {
      const el = document.getElementById("set-" + anchor);
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  }

  // ---------- 화면: 장바구니 ----------
  function renderCart() {
    const lines = cartLines();
    if (!lines.length) {
      app.innerHTML = `<div class="wrap narrow empty"><h1>장바구니</h1><p class="muted">장바구니가 비어 있어요.</p><a class="btn" href="#/">쇼핑 계속하기</a></div>`;
      return;
    }
    const t = totals(lines);
    const probs = stockProblems(lines);
    const probIds = probs.map((x) => x.p.id);
    app.innerHTML = `<div class="wrap narrow">
      <h1>장바구니</h1>
      ${probs.length ? `<div class="notice warn">${probs.map((x) => x.left <= 0
        ? `<b>${esc(x.p.name)}</b> 품절 — ${esc(STOCK_MSG.split("\n").pop())}`
        : `<b>${esc(x.p.name)}</b> 남은 수량은 ${x.left}개입니다. 수량을 줄여주세요.`).join("<br>")}</div>` : ""}
      <div class="cart-list">
        ${lines.map((l) => `
          <div class="cart-item" data-key="${esc(l.c.key)}">
            <a class="ci-thumb" href="#/product/${encodeURIComponent(l.p.id)}">${imgTag(l.p.images && l.p.images[0], l.p.name)}</a>
            <div class="ci-info">
              <b>${esc(l.p.name)}</b>
              ${Object.keys(l.c.sel).length ? `<p class="muted small">${esc(optText(l.c.sel))}</p>` : ""}
              <p class="small">${won(l.unit)}${probIds.indexOf(l.p.id) !== -1 ? ' <span class="stock-warn">재고 부족</span>' : ""}</p>
              <div class="ci-bottom">${stepper(l.c.qty)}<b>${won(l.sub)}</b></div>
            </div>
            <button type="button" class="ci-del" aria-label="삭제">✕</button>
          </div>`).join("")}
      </div>
      ${summaryBox(t)}
      ${probs.length ? '<button class="btn block" disabled>재고를 확인해주세요</button>' : '<a class="btn block" href="#/checkout">주문하기</a>'}
      <a class="btn ghost block mt8" href="#/">쇼핑 계속하기</a>
    </div>`;

    $all(".cart-item").forEach((el) => {
      const key = el.dataset.key;
      const item = cart.find((c) => c.key === key);
      const others = () => cart.filter((c) => c.pid === item.pid && c !== item).reduce((a, c) => a + c.qty, 0);
      bindStepper(el.querySelector(".stepper"), (v) => { item.qty = v; saveCart(); renderCart(); },
        () => Math.max(item.qty, stockLeft(item.pid) - others()));
      el.querySelector(".ci-del").addEventListener("click", () => {
        cart = cart.filter((c) => c.key !== key);
        saveCart();
        renderCart();
      });
    });
  }

  // ---------- 화면: 주문서 ----------
  function field(name, label, type, ph, required, err, autocomplete) {
    return `<div class="field">
      <label for="f_${name}">${esc(label)}${required ? '<span class="req">*</span>' : ""}</label>
      <input id="f_${name}" name="${name}" type="${type}" placeholder="${esc(ph)}" autocomplete="${autocomplete}"${required ? " data-req" : ""}>
      <div class="err">${esc(err)}</div>
    </div>`;
  }

  function renderCheckout() {
    const lines = cartLines();
    if (!lines.length || stockProblems(lines).length) { location.hash = "#/cart"; return; }
    const t = totals(lines);
    const ex = CFG.extraField;

    app.innerHTML = `<div class="wrap narrow">
      <h1>주문서 작성</h1>
      <div class="box">
        <div class="box-title">주문 상품</div>
        ${lines.map((l) => `<div class="mini"><span>${esc(l.p.name)}${Object.keys(l.c.sel).length ? `<small>${esc(optText(l.c.sel))}</small>` : ""}</span><span>${l.c.qty}개 · ${won(l.sub)}</span></div>`).join("")}
      </div>
      ${summaryBox(t)}
      <form id="orderForm" novalidate>
        ${field("name", "이름", "text", "홍길동", true, "이름을 입력해주세요", "name")}
        ${field("phone", "연락처", "tel", "010-1234-5678", true, "올바른 휴대폰 번호를 입력해주세요", "tel")}
        ${field("address", "배송 주소", "text", "도로명 주소 + 상세 주소", true, "주소를 입력해주세요", "street-address")}
        ${ex ? field("extra", ex.label, "text", ex.placeholder || "", !!ex.required, ex.label + "을(를) 입력해주세요", "off") : ""}
        <div class="field">
          <label for="f_request">요청사항</label>
          <textarea id="f_request" name="request" rows="3" placeholder="배송/제작 관련 요청사항 (선택)"></textarea>
        </div>
        <div class="consent">
          <div class="consent-text">${nl2br(CFG.privacyText || "")}</div>
          <label class="check"><input type="checkbox" id="f_consent" name="consent"> 개인정보 수집·이용에 동의합니다 <span class="req">*</span></label>
          <div class="err">동의가 필요합니다</div>
        </div>
        ${DISC ? `<div class="consent">
          <details class="disc-details" open>
            <summary>${esc(DISC.title || "구매 전 유의사항")}</summary>
            ${disclaimerList()}
          </details>
          <label class="check"><input type="checkbox" id="f_agree" name="agree"> 구매 전 유의사항(면책 안내)을 확인했고 동의합니다 <span class="req">*</span></label>
          <div class="err">유의사항 확인·동의가 필요합니다</div>
        </div>` : ""}
        <div class="notice">주문서 제출 후 안내되는 계좌로 <b>${won(t.total)}</b>을 입금하시면 주문이 확정됩니다.</div>
        <button type="submit" class="btn block" id="submitBtn">주문서 제출하기</button>
      </form>
    </div>`;

    const form = $("#orderForm");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = {};
      ["name", "phone", "address", "extra", "request"].forEach((k) => {
        const el = form.elements[k];
        v[k] = el ? el.value.trim() : "";
      });

      let first = null;
      const mark = (el, bad) => {
        el.closest(".field, .consent").classList.toggle("invalid", bad);
        if (bad && !first) first = el;
      };
      $all("[data-req]", form).forEach((el) => mark(el, !el.value.trim()));
      mark(form.elements.phone, !/^01[016789]\d{7,8}$/.test(digits(v.phone)));
      const consent = $("#f_consent");
      mark(consent, !consent.checked);
      const agree = $("#f_agree");
      if (agree) mark(agree, !agree.checked);

      if (first) {
        first.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      v.phone = formatPhone(v.phone);
      const btn = $("#submitBtn");
      btn.disabled = true;
      btn.textContent = "재고 확인 중...";
      // 제출 직전에 최신 재고를 한 번 더 확인
      fetchStock().then(() => {
        const probs = stockProblems(lines);
        if (probs.length) {
          btn.disabled = false;
          btn.textContent = "주문서 제출하기";
          toast("그 사이 재고가 바뀌었어요. 장바구니를 확인해주세요.");
          location.hash = "#/cart";
          return;
        }
        submitOrder(v, lines, t);
      });
    });
  }

  function makeOrderNo() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return (
      String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate()) + "-" +
      p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) +
      String(Math.floor(Math.random() * 90) + 10)
    );
  }

  async function submitOrder(v, lines, t) {
    const btn = $("#submitBtn");
    btn.disabled = true;
    btn.textContent = "제출 중...";

    const items =
      lines.map((l, i) =>
        `${i + 1}. ${l.p.name}` +
        (Object.keys(l.c.sel).length ? `\n   ${optText(l.c.sel)}` : "") +
        `\n   수량 ${l.c.qty}개 / ${won(l.sub)}`
      ).join("\n") +
      `\n\n상품금액 ${won(t.sub)} + 배송비 ${won(t.ship)}` +
      (DISC ? `\n※ 구매 전 유의사항(면책 안내) 확인·동의함` : "");

    const order = {
      no: makeOrderNo(),
      name: v.name,
      items,
      total: t.total,
      lines: lines.map((l) => ({ pid: l.p.id, qty: l.c.qty })),
      at: new Date().toISOString()
    };

    const F = CFG.form || {};
    const E = F.entries || {};
    // 폼 주소나 entry 번호가 예시값 그대로면 전송하지 않음 (빈 응답 방지)
    const entryList = Object.keys(E).map((k) => E[k]);
    const configured =
      !!F.action &&
      F.action.indexOf("YOUR_FORM_ID") === -1 &&
      entryList.length > 0 &&
      entryList.every((e) => /^entry\.\d+$/.test(e) && !/^entry\.0+\d$/.test(e));
    order.test = !configured;

    try {
      if (configured) {
        const body = new URLSearchParams();
        const put = (k, val) => { if (E[k]) body.append(E[k], val); };
        put("orderNo", order.no);
        put("name", v.name);
        put("phone", v.phone);
        put("address", v.address);
        put("extra", v.extra);
        put("request", v.request);
        put("items", items);
        put("total", won(t.total));
        // 1) Apps Script 가 재고 · 품절 옵션을 한 번 더 확인한 뒤 구글폼으로 넘김
        // 2) Apps Script 가 아직 예전 버전이면(order 를 모름) 예전처럼 구글폼으로 바로 보냄
        let sent = false;
        if (CFG.lookupUrl) {
          const r = await fetch(CFG.lookupUrl, { method: "POST", body: JSON.stringify({
            mode: "order", action: F.action, entries: Object.fromEntries(body.entries()),
            lines: lines.map((l) => ({ pid: l.p.id, sel: l.c.sel, qty: l.c.qty }))
          }) }).then((x) => x.json());
          if (r && r.ok) {
            sent = true;
          } else if (r && (r.error === "stock" || r.error === "color" || r.error === "changed")) {
            await fetchStock();
            btn.disabled = false;
            btn.textContent = "주문서 제출하기";
            toast(r.error === "color" ? "고르신 옵션이 그 사이 품절됐어요. 장바구니를 확인해주세요." : "그 사이 재고가 바뀌었어요. 장바구니를 확인해주세요.");
            location.hash = "#/cart";
            return;
          } else if (!r || (r.error !== "auth" && r.error !== "bad_request")) {
            throw new Error((r && r.error) || "order");
          }
        }
        // 구글폼은 CORS 응답을 주지 않으므로 no-cors 로 보냄 (결과는 읽을 수 없음)
        if (!sent) await fetch(F.action, { method: "POST", mode: "no-cors", body });
      }
      store.set(LAST_KEY, order);
      const list = store.get(ORDERS_KEY, []);
      list.unshift(order);
      store.set(ORDERS_KEY, list.slice(0, 30));
      cart = [];
      saveCart();
      location.hash = "#/done";
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "주문서 제출하기";
      toast("전송에 실패했어요. 네트워크를 확인하고 다시 시도해주세요.");
    }
  }

  // ---------- 화면: 주문 완료 ----------
  function renderDone() {
    const o = store.get(LAST_KEY, null);
    if (!o) { location.hash = "#/"; return; }
    const b = CFG.bank || {};

    app.innerHTML = `<div class="wrap narrow">
      <div class="done"><div class="check">✓</div><h1>주문서가 접수되었어요</h1>
        <p class="muted">아래 계좌로 입금해 주시면 확인 후 제작/발송이 진행됩니다.</p></div>
      ${o.test ? '<div class="notice warn">테스트 모드: config.js 에 구글폼이 연결되지 않아 주문 내용이 전송되지 않았습니다.</div>' : ""}
      <div class="box">
        ${row("주문번호", `<b>${esc(o.no)}</b>`)}
        ${row("입금 금액", `<b class="accent">${won(o.total)}</b>`)}
        ${row("은행", esc(b.name))}
        ${row("계좌번호", `<span class="copy"><b>${esc(b.number)}</b><button type="button" class="copy-btn" id="copyAcct">복사</button></span>`)}
        ${row("예금주", esc(b.holder))}
        ${row("입금자명", esc(o.name))}
      </div>
      <p class="muted small">입금자명은 주문자 이름과 같게 해주세요. ${esc(CFG.depositDeadline || "")}</p>
      ${CFG.shippingPolicy ? `<div class="ship-policy"><span>🚚</span><p>${nl2br(CFG.shippingPolicy)}</p></div>` : ""}
      <div class="box"><div class="box-title">주문 내역</div><pre class="items">${esc(o.items)}</pre></div>
      <a class="btn block" href="#/orders">주문내역 보기</a>
      <a class="btn ghost block mt8" href="#/">홈으로</a>
    </div>`;

    $("#copyAcct").addEventListener("click", () => copyText(b.number || ""));
  }

  // ---------- 화면: 의견 · 문의 (#/contact, #/contact/상품id) · 내 문의 (#/inquiry, #/inquiry/접수번호) ----------
  //  order-lookup.gs 의 mode "contact" 로 보내 '의견문의' 시트에 쌓고, 텔레그램 알림이 켜져 있으면 함께 알림
  //  답변은 사이트 안에서 주고받음: 접수번호 + 문의 비밀번호로 '내 문의'에서 확인하고 이어서 글을 남김
  const CONTACT_TYPES = ["제품 문의", "주문 · 배송", "불량 · A/S", "의견 · 제안"];
  const CONTACT_LAST = "shop_contact_last_v1";
  const MY_CT_KEY = "shop_my_contacts_v1";     // 이 기기에서 보낸 문의 [{no, pw, type, at, seen}]
  const MY_CT_CHECK = "shop_my_contacts_check_v1";

  const myContacts = () => store.get(MY_CT_KEY, []);
  function saveMyContact(c) {
    const list = myContacts().filter((x) => x.no !== c.no);
    list.unshift(Object.assign({ seen: 0, at: Date.now() }, c));
    store.set(MY_CT_KEY, list.slice(0, 20));
  }
  function patchMyContact(no, patch) {
    store.set(MY_CT_KEY, myContacts().map((x) => (x.no === no ? Object.assign({}, x, patch) : x)));
  }
  const ctPost = (body) => fetch(CFG.lookupUrl, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
  const unreadOf = (x) => Math.max(0, (x.replies || 0) - (x.seen || 0));

  // 이 기기의 문의에 새 답변이 왔는지 확인 (페이지를 열 때, 5분에 한 번)
  async function checkMyContacts(force) {
    const list = myContacts();
    if (!CFG.lookupUrl || !list.length) { markUnread(); return; }
    const last = Number(store.get(MY_CT_CHECK, 0));
    if (!force && Date.now() - last < 5 * 60 * 1000) { markUnread(); return; }
    store.set(MY_CT_CHECK, Date.now());
    try {
      const d = await ctPost({ mode: "contact_check", items: list.slice(0, 10).map((x) => ({ no: x.no, pw: x.pw })) });
      if (!d.ok) return;
      const before = list.reduce((n, x) => n + unreadOf(x), 0);
      (d.items || []).forEach((it) => patchMyContact(it.no, { replies: it.replies, status: it.status }));
      const after = markUnread();
      if (location.hash === "#/inquiry") renderInquiry("");
      const cm = $(".ct-mine span");
      if (cm && after) cm.innerHTML = '<span class="dot-new">새 답변</span> →';
      if (after > before && location.hash.indexOf("#/inquiry") !== 0) toast("문의에 답변이 도착했어요 · 아래 '내 문의'에서 확인");
    } catch (e) {}
  }
  function markUnread() {
    const n = myContacts().reduce((s, x) => s + unreadOf(x), 0);
    $all(".my-ct-link").forEach((a) => {
      a.textContent = "내 문의" + (n ? ` (새 답변 ${n})` : "");
      a.classList.toggle("has-new", !!n);
      const w = a.closest(".my-ct-wrap");
      if (w) w.hidden = !myContacts().length;
    });
    return n;
  }

  function renderContact(pid) {
    const pre = findProduct(pid);
    let type = pre ? "제품 문의" : CONTACT_TYPES[0];
    if (!CFG.lookupUrl) {
      app.innerHTML = `<div class="wrap narrow"><h1>의견 · 문의</h1><div class="notice">문의 접수 기능이 아직 준비되지 않았어요. 판매자에게 직접 연락해주세요.</div></div>`;
      return;
    }
    const mine = myContacts();
    app.innerHTML = `<div class="wrap narrow">
      <h1>의견 · 문의</h1>
      <p class="muted">제품 · 주문 · 설치에 대한 질문이나 바라는 점을 남겨 주세요. 답변은 이 사이트의 <a href="#/inquiry">내 문의</a>에서 바로 확인하고 이어서 대화할 수 있어요.</p>
      ${mine.length ? `<a class="box ct-mine" href="#/inquiry"><b>내 문의 ${mine.length}건</b><span>${mine.some((x) => unreadOf(x)) ? '<span class="dot-new">새 답변</span>' : "답변 확인하기"} →</span></a>` : ""}
      <form id="contactForm" novalidate>
        <div class="field">
          <label>종류<span class="req">*</span></label>
          <div class="ct-types" id="ctTypes">${CONTACT_TYPES.map((t) => `<button type="button" class="chip${t === type ? " on" : ""}" data-type="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        </div>
        <div class="field">
          <label for="f_product">관련 상품</label>
          <select id="f_product" name="product">
            <option value="">선택 안 함</option>
            ${PRODUCTS.map((p) => `<option value="${esc(p.name)}"${pre && pre.id === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}
            <option value="기타">기타 (설명서 · 앱 등)</option>
          </select>
        </div>
        <div class="field" id="ctOrderField" hidden>
          <label for="f_orderNo">주문번호</label>
          <input id="f_orderNo" name="orderNo" type="text" placeholder="예) 261228-10473215 (모르면 비워 두세요)" autocomplete="off">
        </div>
        <div class="field">
          <label for="f_message">내용<span class="req">*</span></label>
          <textarea id="f_message" name="message" rows="7" maxlength="2000" placeholder="궁금한 점이나 의견을 자세히 적어 주세요."></textarea>
          <div class="ct-count"><span id="ctCount">0</span> / 2000</div>
          <div class="err">내용을 5자 이상 입력해주세요</div>
        </div>
        <div class="field">
          <label for="f_ctpw">문의 비밀번호<span class="req">*</span></label>
          <input id="f_ctpw" name="ctpw" type="password" inputmode="numeric" maxlength="20" placeholder="숫자 4자리 이상" autocomplete="new-password">
          <p class="muted small ct-hint">이 기기에서는 따로 입력하지 않아도 답변을 볼 수 있어요. 다른 기기에서 볼 때 접수번호와 이 비밀번호가 필요해요.</p>
          <div class="err">비밀번호를 4자 이상 입력해주세요</div>
        </div>
        ${field("name", "이름 (선택)", "text", "홍길동", false, "", "name")}
        <div class="field">
          <label for="f_contact">연락처 (선택)</label>
          <input id="f_contact" name="contact" type="text" placeholder="급할 때 전화 · 문자 · 메일로도 받고 싶다면" autocomplete="off">
          <div class="err">휴대폰 번호(010-1234-5678)나 이메일 주소를 정확히 입력해주세요</div>
        </div>
        <div class="hp-field" aria-hidden="true"><label>홈페이지 <input name="homepage" type="text" tabindex="-1" autocomplete="off"></label></div>
        <div class="consent" id="ctConsent" hidden>
          <div class="consent-text">답변을 위해 이름과 연락처를 받습니다. 답변 외의 목적으로 쓰지 않으며, 처리가 끝나면 1년 안에 지웁니다.</div>
          <label class="check"><input type="checkbox" id="f_ctconsent"> 개인정보 수집 · 이용에 동의합니다 <span class="req">*</span></label>
          <div class="err">연락처를 남기려면 동의가 필요합니다</div>
        </div>
        <button type="submit" class="btn block" id="ctSubmit">보내기</button>
      </form>
      <div id="ctDone"></div>
    </div>`;

    const form = $("#contactForm");
    const sync = () => {
      const c = form.elements.contact.value.trim();
      $("#ctConsent").hidden = !c;
      $("#ctOrderField").hidden = !(type === "주문 · 배송" || type === "불량 · A/S");
    };
    $all("[data-type]", form).forEach((b) => b.addEventListener("click", () => {
      type = b.dataset.type;
      $all("[data-type]", form).forEach((x) => x.classList.toggle("on", x === b));
      sync();
    }));
    form.elements.contact.addEventListener("input", sync);
    form.elements.message.addEventListener("input", () => { $("#ctCount").textContent = form.elements.message.value.length; });
    sync();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = (k) => (form.elements[k] ? form.elements[k].value.trim() : "");
      const msg = v("message"), contact = v("contact"), pw = form.elements.ctpw.value;
      let first = null;
      const mark = (el, bad) => { el.closest(".field, .consent").classList.toggle("invalid", bad); if (bad && !first) first = el; };
      mark(form.elements.message, msg.length < 5);
      mark(form.elements.ctpw, pw.length < 4);
      const okContact = !contact || /^01[016789]\d{7,8}$/.test(digits(contact)) && !/[^\d\s-]/.test(contact) || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
      mark(form.elements.contact, !okContact);
      if (contact) mark($("#f_ctconsent"), !$("#f_ctconsent").checked);
      if (first) { first.scrollIntoView({ behavior: "smooth", block: "center" }); return; }

      const last = Number(store.get(CONTACT_LAST, 0));
      if (Date.now() - last < 30000) { toast("방금 보냈어요. 잠시 후 다시 보내주세요"); return; }

      const btn = $("#ctSubmit");
      btn.disabled = true; btn.textContent = "보내는 중...";
      const fail = (m) => { btn.disabled = false; btn.textContent = "보내기"; toast(m); };
      try {
        const d = await ctPost({
          mode: "contact", type, product: v("product"), orderNo: $("#ctOrderField").hidden ? "" : v("orderNo"),
          message: msg, name: v("name"), contact: /@/.test(contact) ? contact : (contact ? formatPhone(contact) : ""),
          pw, homepage: v("homepage")
        });
        if (!d.ok) {
          fail(d.error === "rate" ? "지금은 문의가 많아요. 잠시 후 다시 보내주세요" : d.error === "pw" ? "비밀번호를 4자 이상 입력해주세요" : d.error === "bad_request" || d.error === "auth" ? "문의 접수 기능을 준비하고 있어요. 잠시 후 다시 시도해주세요" : "보내지 못했어요 (" + (d.error || "오류") + ")");
          return;
        }
        store.set(CONTACT_LAST, Date.now());
        if (d.no && d.no !== "-") saveMyContact({ no: d.no, pw, type, replies: 0, status: "새 문의" });
        markUnread();
        form.remove();
        $("#ctDone").innerHTML = `<div class="done"><div class="check">✓</div><h2>잘 받았어요</h2>
            <p class="muted">답변이 오면 이 사이트의 '내 문의'에서 바로 볼 수 있어요.${contact ? " 급한 건 남겨 주신 연락처로도 드릴게요." : ""}</p></div>
          <div class="box">${row("접수번호", `<b>${esc(d.no || "")}</b>`)}${row("종류", esc(type))}</div>
          <p class="muted small">다른 기기에서 볼 때는 접수번호와 문의 비밀번호가 필요해요. 접수번호를 적어 두세요.</p>
          <a class="btn block" href="#/inquiry/${encodeURIComponent(d.no || "")}">내 문의 보기</a>
          <button type="button" class="btn ghost block mt8" id="ctAgain">다른 문의 남기기</button>`;
        $("#ctAgain").addEventListener("click", () => renderContact(pid));
        window.scrollTo(0, 0);
      } catch (err) {
        fail("연결에 실패했어요. 잠시 후 다시 시도해주세요");
      }
    });
  }

  // 대화 말풍선
  function threadHtml(item, thread, sellerSide) {
    const fmtAt = (s) => String(s || "").slice(5, 16).replace(/-/g, ".");
    const first = `<div class="bub ${sellerSide ? "them" : "me"}"><div class="bub-who">${sellerSide ? "손님" : "나"} · ${esc(fmtAt(item.date))}</div>${nl2br(item.message)}</div>`;
    return first + (thread || []).map((m) => {
      const mine = sellerSide ? m.from === "seller" : m.from === "customer";
      const who = m.from === "seller" ? (sellerSide ? "판매자(나)" : (CFG.shopName || "판매자")) : (sellerSide ? "손님" : "나");
      return `<div class="bub ${mine ? "me" : "them"}${m.from === "seller" ? " seller" : ""}"><div class="bub-who">${esc(who)} · ${esc(fmtAt(m.at))}</div>${nl2br(m.text)}</div>`;
    }).join("");
  }

  function renderInquiry(no) {
    if (!CFG.lookupUrl) { renderContact(); return; }
    no = String(no || "").trim().toUpperCase();
    const mine = myContacts();
    const saved = mine.find((x) => x.no === no);
    if (!no || !saved) {
      app.innerHTML = `<div class="wrap narrow">
        <h1>내 문의</h1>
        <p class="muted">보낸 문의와 판매자 답변을 여기서 확인하고 이어서 대화할 수 있어요.</p>
        ${mine.length ? mine.map((x) => `<a class="box ct-item" href="#/inquiry/${encodeURIComponent(x.no)}">
            <div class="row"><b>${esc(x.type || "문의")}</b><span class="muted small">${esc(fmtDate(x.at))}</span></div>
            <div class="row"><span class="muted small">${esc(x.no)}</span><span>${unreadOf(x) ? `<span class="dot-new">새 답변 ${unreadOf(x)}</span>` : esc(x.status || "")}</span></div>
          </a>`).join("") : '<p class="muted">이 기기에서 보낸 문의가 없어요.</p>'}
        <div class="box-title mt24">다른 기기에서 보낸 문의 찾기</div>
        <form class="box lookup" id="ctLookup" novalidate>
          ${field("lno", "접수번호", "text", "예) Q261231-14302512", false, "", "off")}
          <div class="field"><label for="f_lpw">문의 비밀번호</label><input id="f_lpw" name="lpw" type="password" maxlength="20" autocomplete="current-password"></div>
          <button type="submit" class="btn block">찾기</button>
        </form>
        <a class="btn ghost block mt16" href="#/contact">새 문의 남기기</a>
      </div>`;
      if (no) $("#f_lno").value = no;
      $("#ctLookup").addEventListener("submit", async (e) => {
        e.preventDefault();
        const lno = $("#f_lno").value.trim().toUpperCase(), lpw = $("#f_lpw").value;
        if (!lno || lpw.length < 4) { toast("접수번호와 비밀번호를 입력해주세요"); return; }
        try {
          const d = await ctPost({ mode: "contact_view", no: lno, pw: lpw });
          if (!d.ok) { toast(d.error === "locked" ? "여러 번 틀려 15분 동안 잠겼어요" : d.error === "auth" || d.error === "not_found" ? "접수번호나 비밀번호가 맞지 않아요" : "찾지 못했어요 (" + (d.error || "오류") + ")"); return; }
          saveMyContact({ no: d.item.no, pw: lpw, type: d.item.type, status: d.item.status, replies: (d.thread || []).filter((m) => m.from === "seller").length });
          location.hash = "#/inquiry/" + encodeURIComponent(d.item.no);
        } catch (err) { toast("연결에 실패했어요"); }
      });
      return;
    }

    app.innerHTML = `<div class="wrap narrow">
      <a class="back" href="#/inquiry">← 내 문의</a>
      <h1>문의 내용</h1>
      <div id="ctView"><p class="muted">불러오는 중...</p></div>
    </div>`;
    const draw = (d) => {
      const it = d.item, th = d.thread || [];
      const replies = th.filter((m) => m.from === "seller").length;
      patchMyContact(it.no, { seen: replies, replies, status: it.status, type: it.type });
      markUnread();
      $("#ctView").innerHTML = `
        <div class="box">${row("접수번호", `<b>${esc(it.no)}</b>`)}${row("종류", esc(it.type))}${it.product ? row("관련 상품", esc(it.product)) : ""}${it.orderNo ? row("주문번호", esc(it.orderNo)) : ""}${row("상태", esc(it.status))}</div>
        <div class="chat">${threadHtml(it, th, false)}</div>
        ${replies ? "" : '<p class="muted small">아직 답변 전이에요. 답변이 오면 사이트에 들어올 때 알려 드려요.</p>'}
        <form class="box" id="ctFollow" novalidate>
          <div class="field"><label for="f_follow">이어서 남기기</label><textarea id="f_follow" rows="4" maxlength="2000" placeholder="추가로 궁금한 점이나 답변에 대한 내용을 적어 주세요."></textarea></div>
          <button type="submit" class="btn block" id="ctFollowBtn">보내기</button>
        </form>
        <button type="button" class="link-btn" id="ctForget">이 기기에서 지우기</button>`;
      $("#ctFollow").addEventListener("submit", async (e) => {
        e.preventDefault();
        const text = $("#f_follow").value.trim();
        if (text.length < 2) { toast("내용을 입력해주세요"); return; }
        const b = $("#ctFollowBtn"); b.disabled = true; b.textContent = "보내는 중...";
        try {
          const r = await ctPost({ mode: "contact_follow", no: it.no, pw: saved.pw, text });
          if (!r.ok) { toast(r.error === "rate" ? "잠시 후 다시 보내주세요" : "보내지 못했어요 (" + (r.error || "오류") + ")"); b.disabled = false; b.textContent = "보내기"; return; }
          toast("보냈어요");
          draw({ item: Object.assign({}, it, { status: "새 문의" }), thread: r.thread });
        } catch (err) { toast("연결에 실패했어요"); b.disabled = false; b.textContent = "보내기"; }
      });
      $("#ctForget").addEventListener("click", () => {
        if (!confirm("이 기기의 '내 문의' 목록에서 지울까요? (문의 자체는 지워지지 않아요)")) return;
        store.set(MY_CT_KEY, myContacts().filter((x) => x.no !== it.no));
        markUnread();
        location.hash = "#/inquiry";
      });
    };
    ctPost({ mode: "contact_view", no: saved.no, pw: saved.pw }).then((d) => {
      if (!$("#ctView")) return;
      if (!d.ok) {
        $("#ctView").innerHTML = `<div class="notice">${d.error === "auth" || d.error === "not_found" ? "문의를 찾지 못했어요. 삭제되었거나 비밀번호가 바뀌었을 수 있어요." : d.error === "bad_request" ? "문의 확인 기능을 준비하고 있어요. 잠시 후 다시 시도해주세요." : "불러오지 못했어요 (" + esc(d.error || "오류") + ")"}</div>`;
        return;
      }
      draw(d);
    }).catch(() => { if ($("#ctView")) $("#ctView").innerHTML = '<div class="notice">연결에 실패했어요. 잠시 후 다시 시도해주세요.</div>'; });
  }

  // ---------- 화면: 주문내역 / 조회 ----------
  function renderOrders() {
    const list = store.get(ORDERS_KEY, []);
    app.innerHTML = `<div class="wrap narrow">
      <h1>주문내역</h1>
      ${CFG.lookupUrl ? `<div class="box">
        <div class="box-title">주문 진행상태 조회 (주문확인 · 입금확인 · 택배발송)</div>
        <p class="muted small">주문할 때 입력한 이름과 연락처로 조회할 수 있어요.</p>
        <form id="lookupForm" class="lookup" novalidate>
          <input name="name" placeholder="주문자 이름" autocomplete="name">
          <input name="phone" type="tel" placeholder="연락처" autocomplete="tel">
          <button class="btn" type="submit">조회</button>
        </form>
        <div id="lookupResult"></div>
        <p class="muted small mt16">주문 · 배송에 대해 궁금한 점은 <a href="#/contact">의견 · 문의</a>로 남겨 주세요.</p>
      </div>` : '<div class="notice">주문 진행상태 조회(주문확인 · 입금확인 · 택배발송)는 준비 중입니다. 궁금한 점은 판매자에게 문의해주세요.</div>'}
      <div class="box-title mt24">이 기기에서 주문한 내역</div>
      ${list.length ? list.map((o) => `
        <div class="box order">
          <div class="row"><span>${esc(fmtDate(o.at))}</span><b>${esc(o.no)}</b></div>
          <pre class="items">${esc(o.items)}</pre>
          <div class="row total"><span>총 결제금액</span><b>${won(o.total)}</b></div>
          ${o.test ? '<span class="tag">테스트</span>' : ""}
          <button type="button" class="link-btn" data-del="${esc(o.no)}">이 기기에서 삭제</button>
        </div>`).join("") : '<p class="muted">이 기기에 저장된 주문이 없어요.</p>'}
    </div>`;

    $all("[data-del]").forEach((b) => b.addEventListener("click", () => {
      store.set(ORDERS_KEY, store.get(ORDERS_KEY, []).filter((o) => o.no !== b.dataset.del));
      renderOrders();
    }));

    const lf = $("#lookupForm");
    if (lf) lf.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = lf.elements.name.value.trim();
      const phone = digits(lf.elements.phone.value);
      if (!name || phone.length < 10) { toast("이름과 연락처를 정확히 입력해주세요"); return; }
      lookup(name, phone, $("#lookupResult"));
    });
  }

  async function lookup(name, phone, box) {
    box.innerHTML = '<p class="muted">조회 중...</p>';
    try {
      const url = CFG.lookupUrl + (CFG.lookupUrl.indexOf("?") === -1 ? "?" : "&") +
        "name=" + encodeURIComponent(name) + "&phone=" + encodeURIComponent(phone);
      const d = await fetch(url).then((r) => r.json());
      if (d && !d.ok && d.error && d.error !== "bad_request") {
        box.innerHTML = `<div class="notice">조회 기능 설정에 문제가 있어요. 판매자에게 알려주세요. (${esc(String(d.error).slice(0, 80))})</div>`;
        return;
      }
      if (!d || !d.ok || !d.orders || !d.orders.length) {
        box.innerHTML = '<div class="notice">일치하는 주문이 없어요. 이름과 연락처를 확인해주세요.<br>방금 주문했다면 잠시 후 다시 조회해보세요.</div>';
        return;
      }
      box.innerHTML = d.orders.map(lookupCard).join("") + bridgeBox(d.bridge);
    } catch (e) {
      box.innerHTML = '<div class="notice">조회에 실패했어요. 잠시 후 다시 시도해주세요.</div>';
    }
  }

  // SHIFTER 구매자 조회 결과 아래: BRIDGE 모드 진입 비밀번호 + 주의사항
  //  비밀번호는 사이트 파일에 없고, Apps Script(order-lookup.gs)의 BRIDGE_PASSWORD 에서만 내려옵니다.
  function bridgeBox(pw) {
    if (!pw) return "";
    const tips = [
      "BRIDGE 모드는 아직 개발 중인 기능입니다. 계기판·차량 상태 표시가 실제와 다르거나 늦게 보일 수 있으니, 표시 값에만 의존해 운전하지 마세요.",
      "BRIDGE 모드로 들어가면 S3XY Gadgets for Tesla(S3XY 앱)와의 쉬프터 버튼 연결이 초기화됩니다. SHIFTER 모드로 돌아온 뒤 S3XY 앱에서 버튼을 다시 등록해야 합니다.",
      "BRIDGE 웹에서는 문 잠금 해제, 트렁크 열기, 주행 제어까지 할 수 있습니다. 처음 들어가면 Wi-Fi 비밀번호를 반드시 처음 값에서 바꿔 주세요.",
      "주행 제어·기어 변경은 주행에 직접 영향을 줍니다. 운전 중에는 조작하지 말고, 처음 쓰는 기능은 안전한 곳에 정차한 상태에서 먼저 시험하세요.",
      "이 비밀번호는 구매하신 분만 사용해 주세요. 다른 사람에게 알려 주거나 인터넷에 올리지 마세요.",
      "BRIDGE 모드 사용으로 생기는 문제는 사용자 본인의 판단과 책임입니다."
    ];
    return `<div class="bridge-box">
      <div class="box-title">🔐 BRIDGE 모드 진입 비밀번호</div>
      <div class="bridge-pw">${esc(pw)}</div>
      <p class="muted small">EVG-SHIFTER 설정 화면에서 BRIDGE 모드로 들어갈 때 입력합니다. 자세한 방법은 <a href="#/guide/evg-bridge-usage">BRIDGE 모드 사용법</a>을 확인하세요.</p>
      <div class="bridge-warn"><b>⚠️ 사용 전 꼭 확인해주세요</b><ul>${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
    </div>`;
  }

  function lookupCard(o) {
    const status = o.status || STATUS_STEPS[0];
    const cancelled = status.indexOf("취소") !== -1;
    const idx = cancelled ? -1 : STATUS_STEPS.indexOf(status);
    const steps = STATUS_STEPS.map((s, i) =>
      `<li class="${idx === -1 ? "" : i < idx ? "done" : i === idx ? "now" : ""}"><i></i><span>${esc(s)}</span></li>`
    ).join("");
    const q = encodeURIComponent(String(o.tracking || "").replace(/[^0-9A-Za-z]/g, ""));   // 네이버는 송장번호만 넣으면 택배 조회 결과를 보여 줌
    const ship = o.tracking
      ? row("택배", esc((o.carrier || "") + " " + o.tracking)) +
        `<a class="btn ghost block mt8" target="_blank" rel="noopener" href="https://search.naver.com/search.naver?where=nexearch&query=${q}">배송 조회</a>`
      : row("택배", "발송 전");
    return `<div class="lk">
      <div class="row"><span>${esc(o.date || "")}</span><b>${esc(o.no || "")}</b></div>
      ${cancelled ? '<div class="notice">취소된 주문입니다.</div>' : `<ol class="steps">${steps}</ol>`}
      ${row("처리상태", `<b>${esc(status)}</b>`)}
      ${row("주문자", esc(o.name || ""))}
      ${row("결제금액", esc(o.total || ""))}
      ${o.items ? `<pre class="items">${esc(o.items)}</pre>` : ""}
      ${ship}
    </div>`;
  }

  // ---------- 동영상 ----------
  // products.js 의 videos: ["https://youtu.be/...", "videos/xxx.mp4", { src: "...", title: "...", poster: "..." }]
  function youtubeId(url) {
    const m = String(url).match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }
  function videoTag(v) {
    const o = typeof v === "string" ? { src: v } : (v || {});
    const src = String(o.src || "").trim();
    if (!src) return "";
    const title = o.title ? `<p class="video-title">${esc(o.title)}</p>` : "";
    const yt = youtubeId(src);
    if (yt) {
      const vertical = o.vertical || /\/shorts\//.test(src);
      return `<figure class="video${vertical ? " vertical" : ""}"><div class="video-box"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1" title="${esc(o.title || "동영상")}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>${title}</figure>`;
    }
    if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(src)) {
      return `<figure class="video${o.vertical ? " vertical" : ""}"><div class="video-box"><video src="${esc(src)}" controls playsinline preload="metadata"${o.poster ? ` poster="${esc(o.poster)}"` : ""}></video></div>${title}</figure>`;
    }
    return `<p><a class="guide-link" href="${esc(src)}" target="_blank" rel="noopener"><span>▶</span>${esc(o.title || "동영상 보기")}<i>→</i></a></p>`;
  }

  // 설명서 단계의 사진: image (+ caption, phone) 하나, 또는 images: ["경로", { src, caption, phone: true }, ...] 여러 장
  function stepImages(st, i) {
    const list = [].concat(st.image ? [{ src: st.image, caption: st.caption, phone: st.phone }] : [],
      (st.images || []).map((x) => (typeof x === "string" ? { src: x } : x || {})));
    return list.filter((x) => x.src).map((x) =>
      `<figure class="gs-img${x.phone ? " phone" : ""}">${imgTag(x.src, x.caption || "단계 " + (i + 1))}${x.caption ? `<figcaption>${esc(x.caption)}</figcaption>` : ""}</figure>`).join("");
  }

  // 설명서 단계의 동영상: video: "유튜브 주소" 또는 { src, title, vertical } / 여러 개면 videos: [...]
  function stepVideos(st) {
    const list = [].concat(st.videos || [], st.video || []).map(videoTag).filter(Boolean); // video: "주소" 또는 video: ["주소1", "주소2"] 모두 가능
    return list.length ? `<div class="gs-videos">${list.join("")}</div>` : "";
  }
  // 설명서 단계의 소리 미리 듣기: sounds: { phases: [[초, "구간"], ...], groups: [{ title, items: [{ src, name, text }] }] }
  function stepSounds(st) {
    const s = st.sounds;
    if (!s || !(s.groups || []).length) return "";
    return `<div class="gs-sounds" data-phases="${esc(JSON.stringify(s.phases || []))}">
      <div class="snd-now"><b>소리를 고르세요</b><span></span></div>
      <div class="snd-bar"><i></i></div>
      ${s.groups.map((g) => `<p class="snd-group">${esc(g.title || "")}</p><div class="snd-list">${(g.items || []).map((x) =>
        `<button type="button" class="snd" data-snd="${esc(x.src)}" aria-pressed="false"><span class="snd-ic" aria-hidden="true"></span><span class="snd-tx"><b>${esc(x.name)}</b><small>${esc(x.text || "")}</small></span></button>`).join("")}</div>`).join("")}
    </div>`;
  }
  // 소리는 한 번에 하나만 재생. 다른 화면으로 가면 멈춤
  const snd = { au: null, btn: null };
  function sndDraw() {
    const { au, btn } = snd;
    const box = btn && btn.closest(".gs-sounds");
    if (!box) return;
    const on = !au.paused && !au.ended;
    $all(".snd", box).forEach((b) => { const p = on && b === btn; b.classList.toggle("on", p); b.setAttribute("aria-pressed", String(p)); if (!p) b.dataset.phase = ""; });
    const now = au.ended ? 0 : au.currentTime;
    const phase = JSON.parse(box.dataset.phases || "[]").filter((x) => x[0] <= now).pop();
    $(".snd-now b", box).textContent = $("b", btn).textContent;
    $(".snd-now span", box).textContent = on && phase ? phase[1] : "멈춤";
    $(".snd-bar i", box).style.width = (au.duration ? now / au.duration * 100 : 0) + "%";
    if (on) btn.dataset.phase = phase ? phase[1] : "";   // 목록을 내려도 지금 구간이 보이게 버튼에도 표시
  }
  function sndStop() { if (snd.au) snd.au.pause(); }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-snd]");
    if (!b) return;
    if (!snd.au) {
      snd.au = new Audio();
      ["timeupdate", "play", "pause", "ended"].forEach((n) => snd.au.addEventListener(n, sndDraw));
    }
    const au = snd.au;
    if (snd.btn === b && !au.paused) { au.pause(); return; }
    snd.btn = b;
    au.src = b.dataset.snd;
    au.play().catch((err) => {
      if (err.name === "AbortError") return;
      const box = b.closest(".gs-sounds");
      if (box) $(".snd-now span", box).textContent = "재생하지 못했습니다. 다시 눌러 주세요";
    });
  });
  window.addEventListener("hashchange", sndStop);

  // 단계 바로가기 링크: 사이트 안(#/)은 그대로, 파일(zip·apk·bin·pdf 등)은 내려받기, 그 밖의 외부 주소는 새 탭
  function linkAttrs(href) {
    const h = String(href || "");
    if (h.charAt(0) === "#") return "";
    if (/\.(zip|apk|bin|pdf|stl|3mf|step|txt|csv|exe)(\?|#|$)/i.test(h) || /\/releases\/(latest\/)?download\//.test(h)) return " download";
    return ' target="_blank" rel="noopener"';
  }

  // ---------- 화면: 관리자 (주문 진행상황 관리) ----------
  //  주소: #/admin  (메뉴에는 없음). Apps Script 의 ADMIN_PASSWORD 로 로그인
  const ADMIN_KEY = "shop_admin_key_v1";
  const ADMIN_STATUSES = STATUS_STEPS.concat(["주문 취소"]);
  const admin = { orders: [], filter: "all", q: "" };

  function adminKey() {
    // 탭 로그인(sessionStorage) 우선, 없으면 "이 기기에서 로그인 유지"(localStorage)
    try { const k = sessionStorage.getItem(ADMIN_KEY); if (k) return k; } catch (e) {}
    try { return localStorage.getItem(ADMIN_KEY) || ""; } catch (e) { return ""; }
  }
  function setAdminKey(k, remember) {
    try { k ? sessionStorage.setItem(ADMIN_KEY, k) : sessionStorage.removeItem(ADMIN_KEY); } catch (e) {}
    // remember = true 면 탭을 닫아도 이 기기에서 로그인 유지, 빈 값이면 둘 다 지움(로그아웃)
    try { if (!k) localStorage.removeItem(ADMIN_KEY); else if (remember) localStorage.setItem(ADMIN_KEY, k); } catch (e) {}
  }

  async function adminCall(body) {
    const r = await fetch(CFG.lookupUrl, { method: "POST", body: JSON.stringify(Object.assign({ key: adminKey() }, body)) });
    return r.json();
  }

  function renderAdmin() {
    if (!CFG.lookupUrl) {
      app.innerHTML = `<div class="wrap narrow"><h1>주문 관리</h1>
        <div class="notice">관리자 기능을 쓰려면 Apps Script(order-lookup.gs)를 배포하고 config.js 의 <b>lookupUrl</b> 에 웹 앱 주소를 넣어주세요. (README 4번)</div></div>`;
      return;
    }
    if (!adminKey()) {
      app.innerHTML = `<div class="wrap narrow"><h1>주문 관리</h1>
        <form id="adminLogin" class="box admin-login" novalidate>
          <div class="box-title">관리자 로그인</div>
          <input type="password" name="pw" placeholder="비밀번호" autocomplete="current-password">
          <label class="admin-remember"><input type="checkbox" name="remember" checked> 이 기기에서 로그인 유지</label>
          <button class="btn block mt8" type="submit">로그인</button>
          <p class="muted small">체크하면 탭을 닫아도 이 기기에서는 로그인이 유지되고, 로그아웃을 누르면 해제됩니다. 여러 사람이 쓰는 PC에서는 체크를 끄세요.</p>
        </form></div>`;
      $("#adminLogin").addEventListener("submit", async (e) => {
        e.preventDefault();
        const pw = e.target.elements.pw.value;
        if (!pw) return;
        setAdminKey(pw, !!(e.target.elements.remember && e.target.elements.remember.checked));
        const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "확인 중...";
        try {
          const d = await adminCall({ mode: "admin_ping" });
          if (!d.ok) { setAdminKey(""); toast(d.error === "locked" ? "비밀번호를 여러 번 틀려 15분 동안 잠겼어요" : "비밀번호가 맞지 않아요"); btn.disabled = false; btn.textContent = "로그인"; return; }
          renderAdmin();
        } catch (err) { setAdminKey(""); toast("연결에 실패했어요"); btn.disabled = false; btn.textContent = "로그인"; }
      });
      return;
    }
    const tab = admin.tab || "orders";
    try { localStorage.setItem(NOTRACK_KEY, "1"); } catch (e) {}   // 관리자 브라우저는 방문 기록에서 뺌
    app.innerHTML = `<div class="wrap admin">
      <div class="admin-head"><h1>관리자</h1>
        <div class="admin-actions"><button type="button" class="btn ghost sm" id="adminReload">새로고침</button><button type="button" class="btn ghost sm" id="adminLogout">로그아웃</button></div></div>
      <div class="admin-switch">
        <button type="button" class="chip${tab === "orders" ? " on" : ""}" data-tab="orders">주문 관리</button>
        <button type="button" class="chip${tab === "stats" ? " on" : ""}" data-tab="stats">방문 · 다운로드 통계</button>
        <button type="button" class="chip${tab === "app" ? " on" : ""}" data-tab="app">앱 사용 통계</button>
        <button type="button" class="chip${tab === "contact" ? " on" : ""}" data-tab="contact">의견 · 문의</button>
        <button type="button" class="chip${tab === "alarm" ? " on" : ""}" data-tab="alarm">알림</button>
      </div>
      ${tab === "orders" ? `<div id="adminStock" class="stk-list"></div><div class="admin-tools">
        <div class="admin-tabs" id="adminTabs"></div>
        <input id="adminSearch" placeholder="이름 · 연락처 · 주문번호 검색" value="${esc(admin.q)}">
      </div>
      <div id="adminList"><p class="muted">불러오는 중...</p></div>` : tab === "stats" ? '<div id="adminStats"><p class="muted">불러오는 중...</p></div>' : tab === "app" ? '<div id="adminApp" class="st-page"><p class="muted">불러오는 중...</p></div>' : tab === "contact" ? '<div class="admin-tools"><div class="admin-tabs" id="ctTabs"></div></div><div id="adminContact"><p class="muted">불러오는 중...</p></div>' : '<div id="adminAlarm"><p class="muted">불러오는 중...</p></div>'}
    </div>`;
    $all("[data-tab]").forEach((b) => b.addEventListener("click", () => { admin.tab = b.dataset.tab; renderAdmin(); }));
    $("#adminLogout").addEventListener("click", () => { setAdminKey(""); admin.orders = []; renderAdmin(); });
    $("#adminReload").addEventListener("click", () => (tab === "orders" ? loadAdmin() : tab === "stats" ? loadStats() : tab === "app" ? loadAppStats() : tab === "contact" ? loadContacts() : loadAlarm()));
    if (tab === "orders") {
      $("#adminSearch").addEventListener("input", (e) => { admin.q = e.target.value.trim(); drawAdmin(); });
      loadAdmin();
    } else if (tab === "stats") {
      loadStats();
    } else if (tab === "app") {
      loadAppStats();
    } else if (tab === "contact") {
      loadContacts();
    } else {
      loadAlarm();
    }
  }

  async function loadAdmin() {
    const box = $("#adminList");
    if (box) box.innerHTML = '<p class="muted">불러오는 중...</p>';
    try {
      const d = await adminCall({ mode: "admin_list" });
      if (!d.ok) {
        if (d.error === "auth") { setAdminKey(""); toast("다시 로그인해주세요"); renderAdmin(); return; }
        box.innerHTML = `<div class="notice">불러오지 못했어요 (${esc(d.error || "오류")}). 시트 1행 제목을 확인해주세요.</div>`;
        return;
      }
      admin.orders = d.orders || [];
      await fetchStock();   // 남은 수량 계산용
      drawAdmin();
    } catch (e) {
      if (box) box.innerHTML = '<div class="notice">연결에 실패했어요. 잠시 후 새로고침해주세요.</div>';
    }
  }

  // 관리자 화면 위쪽: 남은 수량 · 품절 옵션 (손님 화면에는 품절 여부만 보임)
  function adminStockHtml() {
    return PRODUCTS.map((p) => {
      const st = STOCK[p.id];
      const out = (p.options || []).flatMap((o) => o.choices.filter((c) => c.soldOut).map((c) => c.label));
      if (!st && !out.length && !p.soldOut) return "";
      const left = p.soldOut ? 0 : stockLeft(p.id);
      const lim = left !== Infinity;
      return `<div class="stk${left === 0 ? " out" : lim && left <= 3 ? " low" : ""}"><b>${esc(p.name)}</b>
        <span>${!lim ? "수량 제한 없음" : left === 0 ? "품절" : `남은 수량 <b>${left}</b>개`}${lim && st && typeof st.qty === "number" ? ` <small>(${esc(st.since)} 기준 ${st.qty}개)</small>` : ""}</span>
        ${out.length ? `<span>품절 옵션: ${esc(out.join(", "))}</span>` : ""}</div>`;
    }).join("");
  }

  function drawAdmin() {
    const tabs = $("#adminTabs"), box = $("#adminList");
    if (!tabs || !box) return;
    const sb = $("#adminStock");
    if (sb) sb.innerHTML = adminStockHtml();
    const count = (s) => admin.orders.filter((o) => s === "all" || o.status === s).length;
    tabs.innerHTML = ["all"].concat(ADMIN_STATUSES).map((s) =>
      `<button type="button" class="chip${admin.filter === s ? " on" : ""}" data-f="${esc(s)}">${s === "all" ? "전체" : esc(s)} <b>${count(s)}</b></button>`).join("");
    $all("[data-f]", tabs).forEach((b) => b.addEventListener("click", () => { admin.filter = b.dataset.f; drawAdmin(); }));

    const q = admin.q.toLowerCase(), qd = digits(admin.q);
    const list = admin.orders.filter((o) =>
      (admin.filter === "all" || o.status === admin.filter) &&
      (!q || [o.name, o.no, o.extra].some((x) => String(x || "").toLowerCase().indexOf(q) !== -1) || (qd.length >= 3 && digits(o.phone).indexOf(qd) !== -1)));
    if (!list.length) { box.innerHTML = '<p class="muted">해당하는 주문이 없어요.</p>'; return; }

    box.innerHTML = list.map((o) => {
      const i = admin.orders.indexOf(o);
      const opts = ADMIN_STATUSES.map((s) => `<option${s === o.status ? " selected" : ""}>${esc(s)}</option>`).join("");
      const next = STATUS_STEPS[STATUS_STEPS.indexOf(o.status) + 1];
      return `<div class="box adm-order st-${STATUS_STEPS.indexOf(o.status) === -1 ? "x" : STATUS_STEPS.indexOf(o.status)}" data-i="${i}">
        <div class="adm-top"><b>${esc(o.no)}</b><span class="muted small">${esc(o.date)}</span><span class="adm-st">${esc(o.status)}</span></div>
        <div class="adm-grid">
          <div>
            ${row("주문자", `<b>${esc(o.name)}</b>${o.extra ? ` <span class="muted small">(${esc(o.extra)})</span>` : ""}`)}
            ${row("연락처", o.phone ? `<a href="tel:${esc(digits(o.phone))}">${esc(formatPhone(o.phone))}</a>` : "")}
            ${row("주소", esc(o.address))}
            ${o.request ? row("요청사항", esc(o.request)) : ""}
            ${row("결제금액", `<b class="accent">${esc(o.total)}</b>`)}
            <pre class="items">${esc(o.items)}</pre>
          </div>
          <div class="adm-form">
            <label>처리상태<select name="status">${opts}</select></label>
            <div class="adm-two">
              <label>택배사<input name="carrier" value="${esc(o.carrier || (o.status === "택배발송" ? "" : CFG.shippingCarrier || ""))}"></label>
              <label>송장번호<input name="tracking" inputmode="numeric" value="${esc(o.tracking)}"></label>
            </div>
            <label>관리메모 (고객에게 안 보임)<input name="memo" value="${esc(o.memo)}"></label>
            <div class="btn-row">
              ${next ? `<button type="button" class="btn ghost" data-next="${esc(next)}">→ ${esc(next)}</button>` : ""}
              <button type="button" class="btn" data-save>저장</button>
            </div>
            ${o.changed ? `<p class="muted small">상태 변경: ${esc(o.changed)}</p>` : ""}
            <button type="button" class="adm-del" data-del>주문 삭제</button>
          </div>
        </div>
      </div>`;
    }).join("");

    $all(".adm-order", box).forEach((el) => {
      const o = admin.orders[Number(el.dataset.i)];
      const save = async (status) => {
        const f = (n) => el.querySelector(`[name="${n}"]`).value.trim();
        if (status) el.querySelector('[name="status"]').value = status;
        const st = f("status");
        if (st === "택배발송" && !f("tracking") && !confirm("송장번호 없이 '택배발송'으로 저장할까요?")) return;
        $all("button", el).forEach((b) => (b.disabled = true));
        try {
          const d = await adminCall({ mode: "admin_update", row: o.row, no: o.no, status: st, carrier: f("carrier"), tracking: f("tracking"), memo: f("memo") });
          if (!d.ok) {
            if (d.error === "auth") { setAdminKey(""); renderAdmin(); return; }
            toast("저장 실패: " + (d.error || "오류"));
          } else {
            Object.assign(o, { row: d.row, status: st, carrier: f("carrier"), tracking: f("tracking"), memo: f("memo") }, d.changed ? { changed: d.changed } : {});
            toast(`${o.no} → ${st} 저장됨`);
          }
        } catch (e) { toast("저장 실패: 연결 오류"); }
        drawAdmin();
      };
      el.querySelector("[data-save]").addEventListener("click", () => save());
      const nb = el.querySelector("[data-next]");
      if (nb) nb.addEventListener("click", () => save(nb.dataset.next));
      el.querySelector("[data-del]").addEventListener("click", async () => {
        if (!confirm(`${o.no} (${o.name}) 주문을 시트에서 완전히 지울까요?\n\n지운 주문은 되돌릴 수 없고, 재고 계산에서도 빠집니다.\n(기록을 남기려면 지우지 말고 '주문 취소'로 바꾸세요)`)) return;
        $all("button", el).forEach((b) => (b.disabled = true));
        try {
          const d = await adminCall({ mode: "admin_delete", row: o.row, no: o.no });
          if (d.ok) { toast(`${o.no} 주문을 삭제했어요`); loadAdmin(); return; }
          if (d.error === "auth") { setAdminKey(""); renderAdmin(); return; }
          toast(d.error === "bad_request" ? "Apps Script 를 새 버전으로 배포해야 삭제할 수 있어요" : d.error === "not_found" ? "시트에서 이 주문을 찾지 못했어요. 새로고침해주세요" : "삭제 실패: " + (d.error || "오류"));
        } catch (e) { toast("삭제 실패: 연결 오류"); }
        drawAdmin();
      });
    });
  }

  // ---------- 관리자: 의견 · 문의 (order-lookup.gs 의 admin_contacts / admin_contact_update / admin_contact_delete) ----------
  const CT_STATUSES = ["새 문의", "확인 중", "답변 완료"];
  const actState = { list: [], filter: "all" };

  async function loadContacts() {
    const box = $("#adminContact");
    if (!box) return;
    box.innerHTML = '<p class="muted">불러오는 중...</p>';
    try {
      const d = await adminCall({ mode: "admin_contacts" });
      if (!$("#adminContact")) return;
      if (!d.ok) {
        if (d.error === "auth") { setAdminKey(""); toast("다시 로그인해주세요"); renderAdmin(); return; }
        box.innerHTML = d.error === "bad_request"
          ? '<div class="notice warn">Apps Script 가 의견 · 문의 기능이 없는 예전 버전이에요. 새 order-lookup.gs 를 붙여넣고 새 버전으로 배포해주세요.</div>'
          : `<div class="notice">불러오지 못했어요 (${esc(d.error || "오류")}).</div>`;
        return;
      }
      actState.list = d.items || [];
      drawContacts();
    } catch (e) {
      box.innerHTML = '<div class="notice">연결에 실패했어요. 잠시 후 새로고침해주세요.</div>';
    }
  }

  function drawContacts() {
    const tabs = $("#ctTabs"), box = $("#adminContact");
    if (!tabs || !box) return;
    const all = actState.list;
    const count = (s) => all.filter((x) => s === "all" || x.status === s).length;
    tabs.innerHTML = ["all"].concat(CT_STATUSES).map((s) =>
      `<button type="button" class="chip${actState.filter === s ? " on" : ""}" data-cf="${esc(s)}">${s === "all" ? "전체" : esc(s)} <b>${count(s)}</b></button>`).join("");
    $all("[data-cf]", tabs).forEach((b) => b.addEventListener("click", () => { actState.filter = b.dataset.cf; drawContacts(); }));
    const list = all.filter((x) => actState.filter === "all" || x.status === actState.filter);
    if (!list.length) { box.innerHTML = '<p class="muted">해당하는 문의가 없어요.</p>'; return; }

    box.innerHTML = list.map((x) => {
      const i = all.indexOf(x);
      const si = CT_STATUSES.indexOf(x.status);
      const c = x.contact || "";
      const link = /@/.test(c) ? `<a href="mailto:${esc(c)}">${esc(c)}</a>` : c ? `<a href="tel:${esc(digits(c))}">${esc(c)}</a> · <a href="sms:${esc(digits(c))}">문자</a>` : '<span class="muted">없음 (답변 불가)</span>';
      return `<div class="box adm-ct s${si < 0 ? 0 : si}" data-i="${i}">
        <div class="adm-top"><b>${esc(x.type)}</b><span class="muted small">${esc(x.date)} · ${esc(x.no)}</span><span class="adm-st">${esc(x.status)}</span></div>
        ${x.product ? row("관련 상품", esc(x.product)) : ""}
        ${x.orderNo ? row("주문번호", esc(x.orderNo)) : ""}
        ${row("이름", esc(x.name || "-"))}
        ${row("연락처", link)}
        <div class="chat">${threadHtml(x, x.thread, true)}</div>
        ${x.web ? `<div class="ct-reply"><textarea name="reply" rows="3" maxlength="2000" placeholder="답변을 쓰면 손님이 사이트의 '내 문의'에서 바로 봅니다"></textarea>
          <button type="button" class="btn" data-reply>답변 보내기</button></div>` : '<p class="muted small">예전 방식으로 접수된 문의라 사이트에서 답변을 볼 수 없어요. 연락처로 답해 주세요.</p>'}
        <div class="adm-form">
          <div class="adm-two">
            <label>처리상태<select name="status">${CT_STATUSES.map((s) => `<option${s === x.status ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
            <label>관리메모<input name="memo" value="${esc(x.memo)}"></label>
          </div>
          <div class="btn-row">
            ${x.status !== "답변 완료" ? '<button type="button" class="btn ghost" data-done>→ 답변 완료</button>' : ""}
            <button type="button" class="btn" data-save>저장</button>
          </div>
          ${x.changed ? `<p class="muted small">처리: ${esc(x.changed)}</p>` : ""}
          <button type="button" class="adm-del" data-del>문의 삭제</button>
        </div>
      </div>`;
    }).join("");

    $all(".adm-ct", box).forEach((el) => {
      const x = actState.list[Number(el.dataset.i)];
      const save = async (status) => {
        if (status) el.querySelector('[name="status"]').value = status;
        const st = el.querySelector('[name="status"]').value, memo = el.querySelector('[name="memo"]').value.trim();
        $all("button", el).forEach((b) => (b.disabled = true));
        try {
          const d = await adminCall({ mode: "admin_contact_update", row: x.row, no: x.no, status: st, memo });
          if (d.ok) { Object.assign(x, { row: d.row, status: st, memo, changed: d.changed || x.changed }); toast(`${x.no} → ${st} 저장됨`); }
          else if (d.error === "auth") { setAdminKey(""); renderAdmin(); return; }
          else toast("저장 실패: " + (d.error === "not_found" ? "시트에서 찾지 못했어요. 새로고침해주세요" : d.error || "오류"));
        } catch (e) { toast("저장 실패: 연결 오류"); }
        drawContacts();
      };
      el.querySelector("[data-save]").addEventListener("click", () => save());
      const db = el.querySelector("[data-done]");
      if (db) db.addEventListener("click", () => save("답변 완료"));
      const rb = el.querySelector("[data-reply]");
      if (rb) rb.addEventListener("click", async () => {
        const text = el.querySelector('[name="reply"]').value.trim();
        if (!text) { toast("답변을 입력해주세요"); return; }
        $all("button", el).forEach((b) => (b.disabled = true));
        try {
          const d = await adminCall({ mode: "admin_contact_reply", row: x.row, no: x.no, text });
          if (d.ok) { Object.assign(x, { row: d.row, status: "답변 완료", changed: d.changed, thread: d.thread }); toast(`${x.no} 답변 보냄`); }
          else if (d.error === "auth") { setAdminKey(""); renderAdmin(); return; }
          else toast("보내지 못했어요: " + (d.error === "bad_request" ? "Apps Script 를 새 버전으로 배포해주세요" : d.error || "오류"));
        } catch (e) { toast("보내지 못했어요: 연결 오류"); }
        drawContacts();
      });
      el.querySelector("[data-del]").addEventListener("click", async () => {
        if (!confirm(`${x.no} 문의를 시트에서 지울까요? 되돌릴 수 없어요.`)) return;
        $all("button", el).forEach((b) => (b.disabled = true));
        try {
          const d = await adminCall({ mode: "admin_contact_delete", row: x.row, no: x.no });
          if (d.ok) { toast("삭제했어요"); loadContacts(); return; }
          if (d.error === "auth") { setAdminKey(""); renderAdmin(); return; }
          toast("삭제 실패: " + (d.error || "오류"));
        } catch (e) { toast("삭제 실패: 연결 오류"); }
        drawContacts();
      });
    });
  }

  // ---------- 이미지 크게 보기 (라이트박스) ----------
  //  상품 큰 사진 · 상세 이미지 · 설명서 사진을 누르면 화면 가득 크게 보여 줌
  const ZOOM_SEL = ".main-img img, .desc-img img, .gs-img img";
  const lb = { list: [], i: 0, el: null };

  function lbOpen(list, i) {
    lb.list = list; lb.i = Math.max(0, i);
    if (!lb.el) {
      lb.el = document.createElement("div");
      lb.el.className = "lb";
      lb.el.setAttribute("role", "dialog");
      lb.el.setAttribute("aria-modal", "true");
      lb.el.innerHTML = `<div class="lb-stage"><img class="lb-img" alt=""></div>
        <p class="lb-cap"></p><span class="lb-count"></span>
        <button type="button" class="lb-btn lb-close" aria-label="닫기">✕</button>
        <button type="button" class="lb-btn lb-prev" aria-label="이전">‹</button>
        <button type="button" class="lb-btn lb-next" aria-label="다음">›</button>`;
      document.body.appendChild(lb.el);
      lb.el.addEventListener("click", (e) => {
        const t = e.target;
        if (t.closest(".lb-prev")) return lbGo(-1);
        if (t.closest(".lb-next")) return lbGo(1);
        if (t.classList.contains("lb-img")) { lb.el.classList.toggle("zoomed"); return; }
        lbClose();
      });
      let sx = 0, sy = 0, multi = false;
      lb.el.addEventListener("touchstart", (e) => {
        multi = e.touches.length > 1;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      }, { passive: true });
      lb.el.addEventListener("touchend", (e) => {
        if (multi || lb.el.classList.contains("zoomed") || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) lbGo(dx < 0 ? 1 : -1);
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) lbClose();
      }, { passive: true });
    }
    lb.el.classList.toggle("single", lb.list.length < 2);
    lbShow();
    lb.el.classList.add("open");
    document.documentElement.classList.add("lb-lock");
  }
  function lbShow() {
    const it = lb.list[lb.i] || {};
    const img = $(".lb-img", lb.el);
    lb.el.classList.remove("zoomed");
    img.src = it.src || ""; img.alt = it.alt || "";
    $(".lb-cap", lb.el).textContent = it.cap || "";
    $(".lb-count", lb.el).textContent = lb.list.length > 1 ? `${lb.i + 1} / ${lb.list.length}` : "";
  }
  function lbGo(d) {
    if (lb.list.length < 2) return;
    lb.i = (lb.i + d + lb.list.length) % lb.list.length;
    lbShow();
  }
  function lbClose() {
    if (!lb.el) return;
    lb.el.classList.remove("open", "zoomed");
    document.documentElement.classList.remove("lb-lock");
  }
  const lbItem = (img) => {
    const fig = img.closest("figure");
    const cap = fig && $("figcaption", fig);
    return { src: img.currentSrc || img.src, alt: img.alt, cap: cap ? cap.textContent : "" };
  };

  document.addEventListener("click", (e) => {
    const img = e.target.closest && e.target.closest(ZOOM_SEL);
    if (!img || (lb.el && lb.el.contains(img))) return;
    e.preventDefault();
    let list, i;
    if (img.closest(".main-img")) {
      // 상품 사진: 썸네일 전체를 넘겨 볼 수 있게
      const srcs = $all(".tb").map((t) => t.dataset.src);
      const cur = img.getAttribute("src");
      if (srcs.length && srcs.indexOf(cur) !== -1) {
        list = srcs.map((s) => ({ src: s, alt: img.alt }));
        i = srcs.indexOf(cur);
      } else { list = [lbItem(img)]; i = 0; }
    } else {
      const group = img.closest(".desc-img") ? ".desc-img img" : ".gs-img img";
      const imgs = $all(group);
      list = imgs.map(lbItem); i = imgs.indexOf(img);
    }
    lbOpen(list, i);
  });
  document.addEventListener("keydown", (e) => {
    if (!lb.el || !lb.el.classList.contains("open")) return;
    if (e.key === "Escape") lbClose();
    else if (e.key === "ArrowLeft") lbGo(-1);
    else if (e.key === "ArrowRight") lbGo(1);
  });
  window.addEventListener("hashchange", lbClose);

  // ---------- 방문 · 다운로드 기록 ----------
  //  페이지를 볼 때와 파일을 내려받을 때 Apps Script(lookupUrl)에 짧은 기록을 남김 → 관리자 '통계'에서 확인
  //  개인정보 없음: 이 브라우저에 저장한 임의 ID, 본 페이지, 들어온 사이트 주소(도메인), PC/모바일만 보냄
  //  관리자로 로그인한 브라우저는 기록하지 않음. 끄려면 config.js 에 trackVisits: false
  const VID_KEY = "shop_vid_v1";
  const NOTRACK_KEY = "shop_notrack";
  let lastView = "", refSent = false;

  function visitorId() {
    try {
      let v = localStorage.getItem(VID_KEY);
      if (!v) { v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); localStorage.setItem(VID_KEY, v); }
      return v;
    } catch (e) { return "anon"; }
  }
  function track(type, page, extra) {
    if (!CFG.lookupUrl || CFG.trackVisits === false) return;
    try { if (localStorage.getItem(NOTRACK_KEY)) return; } catch (e) {}
    let ref = "";
    if (!refSent) {
      refSent = true;
      try { const h = document.referrer ? new URL(document.referrer).host : ""; if (h && h !== location.host) ref = h; } catch (e) {}
    }
    const q = { mode: "hit", t: type, p: page, v: visitorId(), r: ref, d: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "pc", x: extra || "" };
    const url = CFG.lookupUrl + (CFG.lookupUrl.indexOf("?") === -1 ? "?" : "&") +
      Object.keys(q).map((k) => k + "=" + encodeURIComponent(String(q[k]).slice(0, 200))).join("&");
    try { fetch(url, { mode: "no-cors", keepalive: true }); } catch (e) {}
  }
  function currentPage() {
    const p = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).slice(0, 2).map((s) => decodeURIComponent(s));
    return "/" + p.join("/");
  }
  function trackView() {
    const page = currentPage();
    if (page === lastView || /^\/admin/.test(page)) return;
    lastView = page;
    track("view", page);
  }
  // 다운로드(APK·펌웨어 zip 등)와 웹 펌웨어 설치 버튼 누름 기록
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const a = t.closest("a[href]");
    if (a) {
      const h = a.getAttribute("href") || "";
      if (a.hasAttribute("download") || /\/releases\/|\.(apk|zip|bin|pdf|stl|3mf)(\?|#|$)/i.test(h)) {
        track("download", currentPage(), decodeURIComponent(h.split("?")[0].split("/").pop() || h));
      }
      return;
    }
    if (t.closest("esp-web-install-button")) track("flash", currentPage(), "웹 펌웨어 설치");
  }, true);

  // ---------- 관리자: 방문 · 다운로드 통계 ----------
  function pageLabel(p) {
    const s = String(p || "/").split("/").filter(Boolean);
    if (!s.length) return "홈";
    const names = { cart: "장바구니", checkout: "주문서 작성", done: "주문 완료", orders: "주문내역", guide: "설명서 목록", notice: "구매 전 유의사항", contact: "의견 · 문의", inquiry: "내 문의", privacy: "개인정보 처리방침" };
    if (s[0] === "product") { const pr = PRODUCTS.find((x) => x.id === s[1]) || (window.PRODUCTS || []).find((x) => x.id === s[1]); return "상품 · " + (pr ? pr.name : s[1]); }
    if (s[0] === "guide" && s[1]) { const g = (typeof findGuide === "function" ? findGuide(s[1]) : GUIDES.find((x) => x.id === s[1])); return "설명서 · " + (g ? g.title : s[1]); }
    return names[s[0]] || "/" + s.join("/");
  }
  // ---------- EVG 오버레이 앱 사용 통계 (order-lookup.gs 의 admin_app) ----------
  async function loadAppStats() {
    const box = $("#adminApp");
    if (!box) return;
    box.innerHTML = '<p class="muted">불러오는 중...</p>';
    let d = null;
    try { d = await adminCall({ mode: "admin_app" }); } catch (e) {}
    if (d && d.error === "auth") { setAdminKey(""); toast("다시 로그인해주세요"); renderAdmin(); return; }
    if (!$("#adminApp")) return;
    box.innerHTML = appStatsHtml(d);
  }
  function appStatsHtml(d) {
    if (!d || !d.ok) return `<div class="notice">앱 사용 통계를 불러오지 못했어요${d && d.error ? " (" + esc(String(d.error).slice(0, 80)) + ")" : ""}. Apps Script 를 새 버전으로 배포했는지 확인해주세요.</div>`;
    const n = (x) => Number(x || 0).toLocaleString("ko-KR");
    const card = (label, v, unit, note) => `<div class="st-card"><span>${label}</span><b>${n(v)}<small>${unit}</small></b><em>${note}</em></div>`;
    const bars = (rows) => {
      const max = Math.max(1, ...rows.map((r) => r[1]));
      return rows.length ? rows.map((r) => `<div class="st-h"><span>${esc(r[0])}</span><div><i style="width:${Math.round(r[1] / max * 100)}%"></i></div><b>${n(r[1])}명</b></div>`).join("") : '<p class="muted small">아직 기록이 없어요.</p>';
    };
    const box = (title, body, note) => `<div class="box"><div class="box-title">${title}</div>${body}${note ? `<p class="muted small">${note}</p>` : ""}</div>`;
    const pick = (o, names) => names.map(([k, t]) => [t, Number((o || {})[k] || 0)]);
    const days = d.days || [], max = Math.max(1, ...days.map((x) => x.users || 0)), dist = d.dist || [];
    const vers = Object.keys(d.vers || {}).sort((a, b) => b.localeCompare(a, "en", { numeric: true })).map((k) => [k, d.vers[k]]);
    return `<div class="st-cards">${card("어제 사용자", d.yesterday, "명", "통계에 동의한 사람")}${card("최근 7일", d.d7, "명", "하루 평균 " + n(d.avg7) + "명")}${card("최근 30일", d.d30, "명", "새 사용자 " + n(d.new30) + "명")}${card("하루 사용 시간", d.min, "분", "1인 하루 평균 " + n(d.uses) + "회")}</div>
      ${box("일별 사용자 (최근 30일)", `<div class="st-bars">${days.map((x) => `<div class="st-bar" title="${esc(x.d)} · ${n(x.users)}명"><i style="height:${Math.round((x.users || 0) / max * 100)}%"></i><span>${x.users || ""}</span><em>${esc(String(x.d).slice(8))}</em></div>`).join("")}</div>`, "막대 = 그날 앱을 사용한 사람 수 (동의한 사람만, 재설치하면 새 사용자로 셉니다). 앱이 다음 날 요약을 보내므로 어제까지 나오고, 최근 며칠은 나중에 늘 수 있어요.")}
      <div class="st-grid">${box("함께 쓰는 내비 (30일)", bars(pick(d.navi, [["naver", "네이버 지도"], ["tmap", "티맵"], ["kakao", "카카오"], ["other", "기타 앱"], ["none", "연동 안 함"]])), "'앱 연동'에서 고른 앱 기준입니다.")}
      ${box("켜 둔 기능 (30일)", bars(pick(d.feats, [["cam", "과속카메라 대응"], ["eco", "에너지 코치"], ["snd", "가상 주행 사운드"], ["sec", "구간단속 관리"], ["car", "차량 직접 연결"]])), "한 사람이 여러 기능을 켤 수 있습니다.")}</div>
      <div class="st-grid">${box("하루 사용 시간 분포 (30일)", bars([["30분 미만", dist[0] || 0], ["30분~1시간", dist[1] || 0], ["1~2시간", dist[2] || 0], ["2시간 이상", dist[3] || 0]]))}
      ${box("앱 버전 (30일)", bars(vers), "통계 기능이 들어간 버전부터 표시됩니다.")}</div>`;
  }

  // ---------- 새 주문 텔레그램 알림 (order-lookup.gs 의 admin_tg) ----------
  async function loadAlarm(req) {
    const box = $("#adminAlarm");
    if (!box) return;
    if (!req) box.innerHTML = '<p class="muted">불러오는 중...</p>';
    let d;
    try { d = await adminCall(Object.assign({ mode: "admin_tg" }, req || {})); }
    catch (e) { box.innerHTML = '<div class="notice">연결에 실패했어요. 잠시 후 새로고침해주세요.</div>'; return; }
    if (!$("#adminAlarm")) return;
    if (!d.ok) {
      if (d.error === "auth") { setAdminKey(""); toast("다시 로그인해주세요"); renderAdmin(); return; }
      if (d.error === "bad_request") {
        box.innerHTML = '<div class="notice warn">Apps Script 가 아직 알림 기능이 없는 예전 버전이에요. 새 order-lookup.gs 를 붙여넣고 새 버전으로 배포해주세요.</div>';
        return;
      }
      toast(d.detail ? "텔레그램 오류: " + d.detail : "처리하지 못했어요");
      if (!req) box.innerHTML = `<div class="notice warn">${esc(d.detail || d.error || "오류")}</div>`;
      return;
    }
    if (req && req.act === "find") {
      const list = d.chats || [];
      const el = $("#tgChats");
      if (el) el.innerHTML = list.length
        ? list.map((c) => `<button type="button" class="btn ghost block mt8" data-chat="${esc(c.id)}" data-name="${esc(c.name)}">${esc(c.name)} 에게 알림 보내기</button>`).join("")
        : '<p class="muted small">찾은 대화방이 없어요. 텔레그램에서 봇에게 아무 말이나 보낸 뒤 다시 눌러주세요.</p>';
      $all("[data-chat]", box).forEach((b) => b.addEventListener("click", () => loadAlarm({ act: "connect", chat: b.dataset.chat, name: b.dataset.name })));
      return;
    }
    if (req && req.act === "test") toast("시험 메시지를 보냈어요");
    if (req && req.act === "connect") toast("알림이 연결됐어요");
    const trig = d.trigger ? "" : '<div class="notice warn">주문 접수 트리거가 아직 없어요. Apps Script 편집기에서 <b>setupOrderAlert</b> 함수를 한 번 실행해주세요.</div>';
    box.innerHTML = '<div class="box"><div class="box-title">새 주문 텔레그램 알림</div>' + (d.state === "no_token"
      ? '<p>봇 토큰이 아직 없어요. Apps Script 의 ⚙ 프로젝트 설정 → 스크립트 속성에 <b>TELEGRAM_BOT_TOKEN</b> 을 넣어주세요.</p>' + trig
      : d.state === "on"
        ? `<p><b>${esc(d.name || "대화방")}</b>(으)로 새 주문 알림을 보내고 있어요.</p>${trig}${d.error ? `<div class="notice warn">최근 알림을 보내지 못했어요: ${esc(d.error)}</div>` : ""}
           <div class="btn-row"><button type="button" class="btn ghost" data-tg="off">알림 끄기</button><button type="button" class="btn" data-tg="test">시험 메시지 보내기</button></div>`
        : `<p>텔레그램에서 만든 봇에게 아무 말이나 보낸 뒤 아래 버튼을 누르세요.</p>${trig}<button type="button" class="btn block" data-tg="find">대화방 찾기</button><div id="tgChats" class="mt16"></div>`)
      + '<p class="muted small mt16">새 의견 · 문의도 같은 대화방으로 알려드려요. 알림에는 연락처와 주소가 들어가지 않아요 (이름은 가려서 표시).</p></div>';
    $all("[data-tg]", box).forEach((b) => b.addEventListener("click", () => loadAlarm({ act: b.dataset.tg })));
  }

  async function loadStats() {
    const box = $("#adminStats");
    if (!box) return;
    box.innerHTML = '<p class="muted">불러오는 중...</p>';
    const repo = CFG.githubRepo || (location.host.split(".")[0] + "/" + location.host);
    let d = null, rel = null;
    await Promise.all([
      adminCall({ mode: "admin_stats", days: 30 }).then((x) => { d = x; }).catch(() => {}),
      fetch(`https://api.github.com/repos/${repo}/releases?per_page=50`).then((r) => (r.ok ? r.json() : null)).then((x) => { rel = x; }).catch(() => {})
    ]);
    if (d && d.error === "auth") { setAdminKey(""); toast("다시 로그인해주세요"); renderAdmin(); return; }
    if (!$("#adminStats")) return;
    box.innerHTML = statsHtml(d, rel, repo);
  }
  function statsHtml(d, rel, repo) {
    const n = (x) => Number(x || 0).toLocaleString("ko-KR");
    const table = (head, rows, empty) => rows.length
      ? `<table class="st-table"><thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : `<p class="muted small">${empty}</p>`;
    let html = "";
    if (!d || !d.ok) {
      html += `<div class="notice">방문 기록을 불러오지 못했어요${d && d.error ? " (" + esc(String(d.error).slice(0, 80)) + ")" : ""}. Apps Script 를 새 버전으로 배포했는지 확인해주세요.</div>`;
    } else {
      const t = d.totals || {};
      const card = (label, o) => `<div class="st-card"><span>${label}</span><b>${n(o && o.visitors)}<small>명</small></b><em>조회 ${n(o && o.views)}</em></div>`;
      html += `<div class="st-cards">${card("오늘", t.today)}${card("최근 7일", t.d7)}${card("최근 30일", t.d30)}${`<div class="st-card"><span>다운로드 (30일)</span><b>${n((d.downloads || []).reduce((s, x) => s + (x[1] || 0), 0))}<small>회</small></b><em>사이트에서 누른 횟수</em></div>`}</div>`;
      const days = d.days || [];
      const max = Math.max(1, ...days.map((x) => x.visitors || 0));
      html += `<div class="box"><div class="box-title">일별 방문자 (최근 ${days.length}일)</div>
        <div class="st-bars">${days.map((x) => `<div class="st-bar" title="${esc(x.d)} · 방문자 ${x.visitors} · 조회 ${x.views}"><i style="height:${Math.round((x.visitors || 0) / max * 100)}%"></i><span>${x.visitors || ""}</span><em>${esc(String(x.d).slice(8))}</em></div>`).join("")}</div>
        <p class="muted small">막대 = 하루 방문자 수 (같은 브라우저는 하루 1명). 막대에 마우스를 올리면 조회수도 보여요.</p></div>`;
      html += `<div class="st-grid">
        <div class="box"><div class="box-title">많이 본 페이지 (30일)</div>${table(["페이지", "조회"], (d.pages || []).map((x) => [esc(pageLabel(x[0])), n(x[1])]), "아직 기록이 없어요.")}</div>
        <div class="box"><div class="box-title">들어온 곳 (30일)</div>${table(["사이트", "방문"], (d.refs || []).map((x) => [esc(x[0]), n(x[1])]), "직접 들어온 방문만 있어요.")}
          <div class="box-title mt16">기기 (30일 방문자)</div>${table(["기기", "방문자"], Object.keys(d.devices || {}).map((k) => [k === "mobile" ? "모바일" : k === "pc" ? "PC" : esc(k), n(d.devices[k])]), "아직 기록이 없어요.")}</div>
      </div>`;
      html += `<div class="box"><div class="box-title">사이트에서 내려받기 · 설치 버튼 누름</div>${table(["파일", "30일", "전체"], (d.downloads || []).map((x) => [esc(x[0]), n(x[1]), n(x[2])]), "아직 기록이 없어요.")}</div>`;
    }
    // GitHub 릴리스 다운로드 수 (GitHub 가 세는 실제 다운로드, 앱 안 업데이트로 받은 것도 포함)
    if (Array.isArray(rel)) {
      const rows = [];
      let total = 0;
      rel.forEach((r) => (r.assets || []).forEach((a) => {
        total += a.download_count || 0;
        rows.push([`<b>${esc(r.name || r.tag_name)}</b><br><span class="muted small">${esc(a.name)} · ${esc(String(r.published_at || "").slice(0, 10))}</span>`, n(a.download_count)]);
      }));
      html += `<div class="box"><div class="box-title">GitHub 릴리스 다운로드 (전체 ${n(total)}회)</div>${table(["릴리스 · 파일", "다운로드"], rows, "릴리스가 없어요.")}
        <p class="muted small">GitHub 가 세는 누적 다운로드 수입니다. 사이트 밖(앱의 '새 버전 확인', 직접 링크)에서 받은 것도 포함됩니다.</p></div>`;
    } else {
      html += `<div class="notice">GitHub 릴리스 다운로드 수를 불러오지 못했어요 (잠시 후 새로고침).</div>`;
    }
    return html;
  }

  // ---------- 라우터 ----------
  function route(keepScroll) {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const page = parts[0] || "";
    const arg = decodeURIComponent(parts[1] || "");
    if (keepScroll !== true) window.scrollTo(0, 0);
    trackView();
    switch (page) {
      case "product": renderProduct(arg); break;
      case "guide": arg ? renderGuide(arg, decodeURIComponent(parts[2] || "")) : renderGuideList(); break;
      case "cart": renderCart(); break;
      case "checkout": renderCheckout(); break;
      case "done": renderDone(); break;
      case "orders": renderOrders(); break;
      case "admin": renderAdmin(); break;
      case "notice": renderNotice(); break;
      case "privacy": renderPrivacy(); break;
      case "contact": renderContact(arg); break;
      case "inquiry": renderInquiry(arg); break;
      default: renderHome();
    }
    const navPage = page === "product" || page === "checkout" || page === "done" ? (page === "product" ? "" : "cart") : page;
    $all(".nav-link").forEach((a) => a.classList.toggle("active", a.dataset.page === navPage));
  }

  // ---------- 초기화 ----------
  // 이미지가 없거나 깨지면 자리표시로 교체
  document.addEventListener("error", (e) => {
    const el = e.target;
    if (!el || el.tagName !== "IMG") return;
    if (el.hasAttribute("data-hide-on-error")) { el.remove(); return; }
    if (el.closest(".logo")) { el.replaceWith(document.createTextNode(CFG.shopName || "SHOP")); return; }
    const s = document.createElement("span");
    s.className = "ph";
    s.textContent = "NO IMAGE";
    el.replaceWith(s);
  }, true);

  // index.html에 검색용 제목이 이미 있으면 그대로 둠 (없을 때만 config 값으로 만듦)
  if (!document.title || document.title.indexOf(CFG.shopName || "SHOP") < 0) {
    document.title = (CFG.shopName || "SHOP") + (CFG.tagline ? " | " + String(CFG.tagline).replace(/\s*\n\s*/g, " ") : "");
  }
  const logo = $("#logo");
  if (CFG.logoImage) logo.innerHTML = `<img src="${esc(CFG.logoImage)}" alt="${esc(CFG.shopName || "")}">`;
  else logo.innerHTML = `<span class="logo-text">${esc(CFG.shopName || "SHOP")}</span>`;
  $("#footerText").textContent = "Copyright © " + new Date().getFullYear() + " " + (CFG.shopName || "") + ". All Rights Reserved.";
  $("#footerNote").textContent = CFG.footerNote || "";
  if (CFG.trademarkNote) {
    const tm = document.createElement("p");
    tm.className = "footer-tm";
    tm.innerHTML = nl2br(CFG.trademarkNote);
    $(".footer").appendChild(tm);
  }
  {
    const fl = document.createElement("p");
    fl.innerHTML = (DISC ? `<a class="footer-link" href="#/notice">${esc(DISC.title || "구매 전 유의사항")}</a> · ` : "") +
      '<a class="footer-link" href="#/contact">의견 · 문의</a><span class="my-ct-wrap"> · <a class="footer-link my-ct-link" href="#/inquiry">내 문의</a></span>' +
      (CFG.privacyPolicy ? ' · <a class="footer-link" href="#/privacy">개인정보 처리방침</a>' : "");
    $(".footer").appendChild(fl);
  }

  // ---------- 화면 테마 (EVG 오버레이 앱과 같은 시스템 / 라이트 / 다크) ----------
  const THEME_KEY = "shop_theme";
  const THEME_MODES = ["system", "light", "dark"];
  const THEME_LABEL = { system: "시스템 설정", light: "라이트", dark: "다크" };
  const THEME_ICON = { system: "◐", light: "☀", dark: "☾" };
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function themeMode() {
    try {
      const m = localStorage.getItem(THEME_KEY);
      return THEME_MODES.indexOf(m) !== -1 ? m : "system";
    } catch (e) {
      return "system";
    }
  }

  function applyTheme() {
    const mode = themeMode();
    const dark = mode === "dark" || (mode === "system" && !!darkQuery && darkQuery.matches);
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    const meta = document.getElementById("metaTheme");
    if (meta) meta.setAttribute("content", dark ? "#0F1115" : "#F4F6F9");
    const btn = $("#themeBtn");
    if (btn) {
      btn.textContent = THEME_ICON[mode];
      btn.title = "화면 테마: " + THEME_LABEL[mode];
      btn.setAttribute("aria-label", "화면 테마: " + THEME_LABEL[mode]);
    }
  }

  const themeBtn = $("#themeBtn");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const next = THEME_MODES[(THEME_MODES.indexOf(themeMode()) + 1) % THEME_MODES.length];
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme();
    toast("화면 테마: " + THEME_LABEL[next]);
  });
  if (darkQuery) {
    const onSys = () => { if (themeMode() === "system") applyTheme(); };
    if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSys);
    else if (darkQuery.addListener) darkQuery.addListener(onSys);
  }
  applyTheme();

  window.addEventListener("hashchange", route);
  window.addEventListener("hashchange", () => checkMyContacts());
  updateBadge();
  route();
  checkMyContacts();
  // 시트의 최신 재고를 받으면 목록·상품·장바구니 화면만 다시 그림 (주문서 입력 중엔 건드리지 않음)
  fetchStock().then((ok) => {
    if (!ok) return;
    const page = location.hash.replace(/^#\/?/, "").split("/")[0] || "";
    if (page === "" || page === "product" || page === "cart") route(true);
  });
})();
