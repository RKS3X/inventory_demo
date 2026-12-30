let items = [],
  txs = [];
let bdMode = "item";
let bdQuery = "";
let bdSort = "qty_asc";
let bdExpanded = false;
const BD_LIMIT = 12;

const CHART_COLORS = [
  "#1f7a53",
  "#3b7a9e",
  "#c68b2c",
  "#5ea885",
  "#8c6d53",
  "#7b9687",
];

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (v) => {
  const d = new Date(v);
  return isNaN(d) ? "" : d.toLocaleDateString("sv");
};
const qtyOf = (i) => {
  const n = Number(i.quantity);
  return Number.isFinite(n) ? n : 0;
};
const catOf = (i) => String(i.category ?? "").trim() || "ไม่ระบุประเภท";
const unitOf = (i) => {
  const u = String(i.unit ?? "").trim();
  return u && u !== "-" ? u : "";
};
const fmtNum = (n) => Number(n || 0).toLocaleString("th-TH");
const fmtPct = (part, total) => {
  if (!(total > 0) || !(part > 0)) return "0%";
  const pct = (part / total) * 100;
  if (pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1).replace(/\.0$/, "")}%`;
};
const fmtDate = (v) => {
  if (!v) return "-";
  const d = new Date(v);
  if (isNaN(d)) return "-";
  return d.toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};
const statusInfo = (qty) => {
  if (qty <= 0) return { cls: "badge-low", label: "หมดแล้ว", isLow: true };
  if (qty <= LOW_STOCK)
    return { cls: "badge-low", label: "ใกล้หมด", isLow: true };
  return { cls: "badge-ok", label: "ปกติ", isLow: false };
};
const meterBar = (pct, isLow, hasQty = true) => {
  const clamped = hasQty ? Math.max(4, Math.min(100, pct)) : 0;
  return `<div class="meter${isLow ? " is-low" : ""}" role="presentation"><i style="width:${clamped}%"></i></div>`;
};

const table = (heads, rows, emptyText = "ไม่มีรายการ", emptyOk = false) => {
  const thead = `<thead><tr>${heads
    .map((h) =>
      typeof h === "string"
        ? `<th>${h}</th>`
        : `<th class="${h.cls || ""}">${h.label}</th>`,
    )
    .join("")}</tr></thead>`;
  const body =
    rows.join("") ||
    `<tr><td colspan="${heads.length}" class="empty-cell${emptyOk ? " is-ok" : ""}">${esc(emptyText)}</td></tr>`;
  return `${thead}<tbody>${body}</tbody>`;
};

const itemCell = (i) => {
  const desc = [
    String(i.description ?? "").trim(),
    Number(i.price) > 0 ? `${fmtNum(i.price)} บาท/หน่วย` : "",
  ].filter(Boolean).join(" · ");
  return `<div class="item-cell">
    <div class="item-title-row">
      <span class="code-chip">${esc(i.item_id)}</span>
      <strong>${esc(i.item_name)}</strong>
    </div>
    ${desc ? `<span class="item-desc">${esc(desc)}</span>` : ""}
  </div>`;
};

const qtyCell = (i, refMax) => {
  const qty = qtyOf(i);
  const st = statusInfo(qty);
  const unit = unitOf(i);
  const pct = refMax > 0 ? (qty / refMax) * 100 : 0;
  return `<div class="qty-stack">
    <div class="qty-line">
      <strong class="${st.isLow ? "low" : ""}">${fmtNum(qty)}</strong>
      ${unit ? `<span class="qty-unit">${esc(unit)}</span>` : ""}
    </div>
    ${meterBar(pct, st.isLow, qty > 0)}
  </div>`;
};

const actionButtons = (id, list, qty = 1) =>
  `<div class="act-group">${list
    .map(
      ([a, t]) =>
        `<button type="button" data-act="${a}" data-id="${esc(id)}"${a === "OUT" && qty <= 0 ? " disabled" : ""}>${t}</button>`,
    )
    .join("")}</div>`;

function dashRow(i, refMax, opts = {}) {
  const qty = qtyOf(i);
  const st = statusInfo(qty);
  const acts = opts.lowOnly
    ? [["IN", "รับเข้า"]]
    : [
        ["IN", "รับเข้า"],
        ["OUT", "เบิกออก"],
      ];
  return `<tr>
    <td>${itemCell(i)}</td>
    <td><span class="cat-pill">${esc(catOf(i))}</span></td>
    <td class="num">${qtyCell(i, refMax)}</td>
    <td><span class="badge ${st.cls}"><i class="dot" aria-hidden="true"></i>${st.label}</span></td>
    ${opts.showUpdated ? `<td class="muted-cell">${esc(fmtDate(i.updated_at))}</td>` : ""}
    <td class="act-cell">${actionButtons(i.item_id, acts, qty)}</td>
  </tr>`;
}

function stockRow(i, refMax) {
  const qty = qtyOf(i);
  const st = statusInfo(qty);
  return `<tr>
    <td>${itemCell(i)}</td>
    <td><span class="cat-pill">${esc(catOf(i))}</span></td>
    <td class="num">${qtyCell(i, refMax)}</td>
    <td><span class="badge ${st.cls}"><i class="dot" aria-hidden="true"></i>${st.label}</span></td>
    <td class="act-cell">${actionButtons(
      i.item_id,
      [
        ["IN", "รับเข้า"],
        ["OUT", "เบิกออก"],
        ["edit", "แก้ไข"],
        ["off", "ปิดใช้งาน"],
      ],
      qty,
    )}</td>
  </tr>`;
}

function buildCategories(live) {
  const map = new Map();
  for (const i of live) {
    const c = catOf(i);
    if (!map.has(c)) map.set(c, { name: c, total: 0, low: 0, items: [] });
    const g = map.get(c);
    const q = qtyOf(i);
    g.total += q;
    if (q <= LOW_STOCK) g.low += 1;
    g.items.push(i);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function renderStats(live, total, lowCount, catCount) {
  const okCount = live.length - lowCount;
  const icoBox = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`;
  const icoLayers = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>`;
  const icoAlert = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`;
  const icoTag = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>`;

  $("stats").innerHTML = `
    <div class="stat-card" data-jump="stock" role="button" tabindex="0" title="ไปที่หน้าจัดการคลัง">
      <div class="stat-top"><span>รายการสิ่งของ</span><span class="stat-ico">${icoBox}</span></div>
      <b class="stat-val">${fmtNum(live.length)}</b>
      <span class="stat-sub">ปกติ ${fmtNum(okCount)} รายการ</span>
    </div>
    <div class="stat-card" data-jump="bd-item" role="button" tabindex="0" title="ดูยอดคงเหลือแยกตามรายการ">
      <div class="stat-top"><span>คงเหลือรวม</span><span class="stat-ico">${icoLayers}</span></div>
      <b class="stat-val">${fmtNum(total)}</b>
      <span class="stat-sub">มูลค่า ${fmtNum(Math.round(live.reduce((s, i) => s + qtyOf(i) * (Number(i.price) || 0), 0) * 100) / 100)} บาท</span>
    </div>
    <div class="stat-card${lowCount > 0 ? " warn" : ""}" data-jump="low" role="button" tabindex="0" title="ดูรายการใกล้หมด">
      <div class="stat-top"><span>ใกล้หมด / หมด</span><span class="stat-ico">${icoAlert}</span></div>
      <b class="stat-val">${fmtNum(lowCount)}</b>
      <span class="stat-sub">${lowCount > 0 ? `คงเหลือ ≤ ${LOW_STOCK}` : "ทุกรายการอยู่ในเกณฑ์ปกติ"}</span>
    </div>
    <div class="stat-card" data-jump="bd-cat" role="button" tabindex="0" title="ดูยอดคงเหลือแยกตามประเภท">
      <div class="stat-top"><span>ประเภทสิ่งของ</span><span class="stat-ico">${icoTag}</span></div>
      <b class="stat-val">${fmtNum(catCount)}</b>
      <span class="stat-sub">ดูแยกตามประเภทด้านล่าง ↓</span>
    </div>`;
}

function renderBreakdownOverview(live, categories, total) {
  if (!(total > 0)) return "";
  const source =
    categories.length > 1
      ? categories.map((c) => ({ label: c.name, total: c.total }))
      : [...live]
          .sort((a, b) => qtyOf(b) - qtyOf(a))
          .map((i) => ({ label: i.item_name, total: qtyOf(i) }));

  const shown = source.slice(0, 5);
  const restTotal = source.slice(5).reduce((s, x) => s + x.total, 0);
  if (restTotal > 0) shown.push({ label: "อื่น ๆ", total: restTotal });

  const segs = shown
    .filter((s) => s.total > 0)
    .map((s, idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      const pct = (s.total / total) * 100;
      return `<i style="width:${pct}%;background:${color}" title="${esc(s.label)}: ${fmtNum(s.total)} (${fmtPct(s.total, total)})"></i>`;
    })
    .join("");

  const legend = shown
    .map((s, idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      return `<span class="bd-leg-item">
        <i style="background:${color}" aria-hidden="true"></i>
        <span class="bd-leg-name">${esc(s.label)}</span>
        <b>${fmtNum(s.total)}</b>
        <span class="bd-leg-pct">${fmtPct(s.total, total)}</span>
      </span>`;
    })
    .join("");

  return `<div class="bd-overview">
    <div class="bd-stack-bar" role="img" aria-label="สัดส่วนยอดคงเหลือ">${segs}</div>
    <div class="bd-legend">${legend}</div>
  </div>`;
}

function renderBreakdownBody() {
  const host = $("bd-body");
  if (!host) return;
  const live = items.filter((i) => i.status === "active");
  const total = live.reduce((s, i) => s + qtyOf(i), 0);
  const maxQty = Math.max(1, ...live.map(qtyOf));

  if (!live.length) {
    host.innerHTML = `<div class="bd-empty">ยังไม่มีรายการสิ่งของในคลัง เพิ่มรายการแรกได้ที่หน้า "จัดการคลัง"</div>`;
    return;
  }

  if (bdMode === "cat") {
    const categories = buildCategories(live);
    const maxCat = Math.max(1, ...categories.map((c) => c.total));
    host.innerHTML = `<div class="bd-cat-grid">${categories
      .map((cat) => {
        const sortedItems = [...cat.items].sort((a, b) => qtyOf(a) - qtyOf(b));
        const pct = total > 0 ? (cat.total / total) * 100 : 0;
        const rowsHtml = sortedItems
          .map((i) => {
            const q = qtyOf(i);
            const st = statusInfo(q);
            const unit = unitOf(i);
            return `<li>
              <span class="bd-cat-item-info">
                <i class="dot ${st.isLow ? "is-low" : "is-ok"}" aria-hidden="true"></i>
                <span class="code-chip">${esc(i.item_id)}</span>
                <span class="bd-cat-item-name">${esc(i.item_name)}</span>
              </span>
              <span class="bd-cat-item-qty${st.isLow ? " low" : ""}">
                <b>${fmtNum(q)}</b>${unit ? ` <small>${esc(unit)}</small>` : ""}
              </span>
            </li>`;
          })
          .join("");
        return `<article class="bd-cat-card">
          <div class="bd-cat-head">
            <div>
              <h3>${esc(cat.name)}</h3>
              <p class="bd-cat-meta">${cat.items.length} รายการ${cat.low > 0 ? ` • <span class="low">ใกล้หมด ${cat.low}</span>` : ""}</p>
            </div>
            <div class="bd-qty">
              <strong>${fmtNum(cat.total)}</strong>
              <span>${fmtPct(cat.total, total)} ของทั้งหมด</span>
            </div>
          </div>
          ${meterBar((cat.total / maxCat) * 100, false, cat.total > 0)}
          <ul class="bd-cat-list">${rowsHtml}</ul>
        </article>`;
      })
      .join("")}</div>`;
    return;
  }

  const q = bdQuery.trim().toLowerCase();
  const filtered = live.filter(
    (i) =>
      !q ||
      `${i.item_id} ${i.item_name} ${catOf(i)} ${i.description ?? ""}`
        .toLowerCase()
        .includes(q),
  );

  const sorted = [...filtered].sort((a, b) => {
    if (bdSort === "qty_desc") return qtyOf(b) - qtyOf(a);
    if (bdSort === "name")
      return String(a.item_name).localeCompare(String(b.item_name), "th");
    return qtyOf(a) - qtyOf(b);
  });

  if (!sorted.length) {
    host.innerHTML = `<div class="bd-empty">ไม่พบรายการที่ตรงกับ "${esc(bdQuery)}"</div>`;
    return;
  }

  const limited =
    !q && !bdExpanded && sorted.length > BD_LIMIT
      ? sorted.slice(0, BD_LIMIT)
      : sorted;

  const cards = limited
    .map((i) => {
      const qty = qtyOf(i);
      const st = statusInfo(qty);
      const unit = unitOf(i);
      const pctOfMax = (qty / maxQty) * 100;
      return `<article class="bd-item${st.isLow ? " is-low" : ""}">
        <div class="bd-row">
          <div class="bd-info">
            <div class="bd-name">${esc(i.item_name)}</div>
            <div class="bd-meta">
              <span class="code-chip">${esc(i.item_id)}</span>
              <span class="cat-pill">${esc(catOf(i))}</span>
            </div>
          </div>
          <div class="bd-qty">
            <strong>${fmtNum(qty)}${unit ? ` <small>${esc(unit)}</small>` : ""}</strong>
            <span>${fmtPct(qty, total)} ของรวม</span>
          </div>
        </div>
        ${meterBar(pctOfMax, st.isLow, qty > 0)}
        <div class="bd-foot">
          <span class="badge ${st.cls}"><i class="dot" aria-hidden="true"></i>${st.label}</span>
          <div class="bd-actions">
            <button type="button" data-act="IN" data-id="${esc(i.item_id)}">+ รับเข้า</button>
            <button type="button" data-act="OUT" data-id="${esc(i.item_id)}"${qty <= 0 ? " disabled" : ""}>− เบิกออก</button>
          </div>
        </div>
      </article>`;
    })
    .join("");

  const toggleBtn =
    !q && sorted.length > BD_LIMIT
      ? `<div class="bd-more">
          <button type="button" class="bd-more-btn" data-bd-toggle="1">
            ${bdExpanded ? "ย่อรายการ" : `ดูทั้งหมด (${sorted.length} รายการ)`}
          </button>
        </div>`
      : "";

  host.innerHTML = `<div class="bd-grid">${cards}</div>${toggleBtn}`;
}

function renderBreakdown(live, categories, total) {
  const host = $("breakdown");
  if (!host) return;
  const sub = live.length
    ? `รวมทั้งหมด ${fmtNum(total)} จาก ${live.length} รายการ • ${categories.length} ประเภท`
    : "ยังไม่มีข้อมูลพัสดุ";

  const tools =
    bdMode === "item" && live.length > 0
      ? `<div class="bd-tools">
          <input id="bdq" type="search" value="${esc(bdQuery)}" placeholder="กรองชื่อ รหัส หรือประเภท…" aria-label="กรองรายการคงเหลือ" />
          <select id="bdsort" aria-label="เรียงลำดับรายการ">
            <option value="qty_asc"${bdSort === "qty_asc" ? " selected" : ""}>คงเหลือน้อย → มาก</option>
            <option value="qty_desc"${bdSort === "qty_desc" ? " selected" : ""}>คงเหลือมาก → น้อย</option>
            <option value="name"${bdSort === "name" ? " selected" : ""}>เรียงตามชื่อ</option>
          </select>
        </div>`
      : "";

  host.innerHTML = `
    <div class="bd-head">
      <div class="bd-title-wrap">
        <h2>${bdMode === "cat" ? "คงเหลือรวมแยกตามประเภท" : "คงเหลือรวมแยกตามรายการ"}</h2>
        <p class="bd-sub">${sub}</p>
      </div>
      <div class="bd-tabs" role="tablist" aria-label="รูปแบบการแยกยอดคงเหลือ">
        <button type="button" role="tab" aria-selected="${bdMode === "item"}" class="${bdMode === "item" ? "on" : ""}" data-bd="item">แยกตามรายการ</button>
        <button type="button" role="tab" aria-selected="${bdMode === "cat"}" class="${bdMode === "cat" ? "on" : ""}" data-bd="cat">แยกตามประเภท</button>
      </div>
    </div>
    ${renderBreakdownOverview(live, categories, total)}
    ${tools}
    <div id="bd-body"></div>`;

  renderBreakdownBody();
}

function render() {
  const live = items.filter((i) => i.status === "active");
  const total = live.reduce((sum, i) => sum + qtyOf(i), 0);
  const categories = buildCategories(live);
  const lowItems = live
    .filter((i) => qtyOf(i) <= LOW_STOCK)
    .sort((a, b) => (qtyOf(a) <= 0) - (qtyOf(b) <= 0) || qtyOf(a) - qtyOf(b));
  const recentItems = [...live]
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .slice(0, 6);
  const maxQty = Math.max(1, ...live.map(qtyOf));

  renderStats(live, total, lowItems.length, categories.length);
  renderBreakdown(live, categories, total);

  if ($("low-count")) {
    $("low-count").textContent = lowItems.length ? `${lowItems.length}` : "0";
    $("low-count").className = `sec-count${lowItems.length ? " is-alert" : " is-ok"}`;
  }
  if ($("recent-count")) {
    $("recent-count").textContent = `${recentItems.length}`;
  }

  $("low").innerHTML = table(
    [
      "สิ่งของ",
      "ประเภท",
      { label: "คงเหลือ", cls: "num" },
      "สถานะ",
      { label: "เติมสต็อก", cls: "act-head" },
    ],
    lowItems.slice(0, 20).map((i) => dashRow(i, Math.max(LOW_STOCK * 2, 1), { lowOnly: true })),
    "สต็อกทุกรายการอยู่ในเกณฑ์ปกติ",
    true,
  );

  $("recent").innerHTML = table(
    [
      "สิ่งของ",
      "ประเภท",
      { label: "คงเหลือ", cls: "num" },
      "สถานะ",
      "อัปเดตล่าสุด",
      { label: "จัดการ", cls: "act-head" },
    ],
    recentItems.map((i) => dashRow(i, maxQty, { showUpdated: true })),
    "ยังไม่มีรายการอัปเดตล่าสุด",
  );

  const cat = $("cat").value;
  $("cat").innerHTML =
    '<option value="">ทุกประเภท</option>' +
    [...new Set(live.map(catOf))]
      .map((c) => `<option>${esc(c)}</option>`)
      .join("");
  $("cat").value = cat;

  const q = $("q").value.trim().toLowerCase();
  $("items").innerHTML = table(
    [
      "สิ่งของ",
      "ประเภท",
      { label: "คงเหลือ", cls: "num" },
      "สถานะ",
      { label: "จัดการ", cls: "act-head" },
    ],
    live
      .filter(
        (i) =>
          (!$("cat").value || catOf(i) === $("cat").value) &&
          `${i.item_id} ${i.item_name} ${catOf(i)} ${i.description ?? ""}`
            .toLowerCase()
            .includes(q),
      )
      .map((i) => stockRow(i, maxQty)),
    "ไม่พบรายการสิ่งของ",
  );

  const lq = $("lq").value.trim().toLowerCase(),
    lt = $("lt").value,
    from = $("from").value,
    to = $("to").value;
  $("txs").innerHTML = table(
    [
      "วันเวลา",
      "สิ่งของ",
      "รายการ",
      { label: "จำนวน", cls: "num" },
      { label: "คงเหลือ", cls: "num" },
      "หมายเหตุ",
    ],
    txs
      .filter(
        (t) =>
          `${t.item_id} ${t.item_name}`.toLowerCase().includes(lq) &&
          (!lt || t.transaction_type === lt) &&
          (!from || day(t.timestamp) >= from) &&
          (!to || day(t.timestamp) <= to),
      )
      .reverse()
      .map(
        (t) => `<tr>
          <td class="muted-cell">${esc(fmtDate(t.timestamp))}</td>
          <td><div class="item-title-row"><span class="code-chip">${esc(t.item_id)}</span><strong>${esc(t.item_name)}</strong></div></td>
          <td><span class="badge ${t.transaction_type === "IN" ? "badge-in" : "badge-out"}">${t.transaction_type === "IN" ? "รับเข้า" : "เบิกออก"}</span></td>
          <td class="num">${t.transaction_type === "IN" ? "+" : "−"}${fmtNum(t.quantity)}</td>
          <td class="num">${fmtNum(t.balance_after)}</td>
          <td class="muted-cell">${esc([t.department, t.note].filter(Boolean).join(" · ")) || "-"}</td>
        </tr>`,
      ),
    "ยังไม่มีประวัติรับเข้า–เบิกออก",
  );
}
