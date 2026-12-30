let job;
// ประเภทตั้งต้น เพิ่มหรือแก้ได้ที่นี่
const BASE_CATS = ["เวชภัณฑ์มิใช่ยา", "วัสดุการแพทย์", "วัสดุวิทยาศาสตร์การแพทย์", "วัสดุทันตกรรม", "ครุภัณฑ์การแพทย์", "โครงการ"];
// หน่วยเบิก (จากชีตสรุปยอดจ่าย)
const DEPTS = ["อุบัติเหตุฉุกเฉิน", "ผู้ป่วยใน", "ผู้ป่วยนอก", "จ่ายกลาง", "ปฐมภูมิฯ", "ทันตกรรม", "ห้องคลอด", "เภสัชกรรม", "เทคนิคการแพทย์", "ไตเทียม", "งานเอ็กซเรย์", "งานประกัน", "ฝังเข็ม", "นวดแพทย์แผนไทย", "ขาเทียม", "กายภาพบำบัด", "กิจกรรมบำบัด", "ทุคคตเวช", "ฝ่ายผลิต", "ผิวหนัง", "โรงครัว", "จิตเวช", "บริหาร", "ห้องผ่าตัด", "แม่บ้าน", "รพ.สต.ตะโกสูง", "รพ.สต.ลำเหย", "รพ.สต.ดอนพุทรา", "รพ.สต.ห้วยพระ", "รพ.สต.ห้วยด้วน", "รพ.สต.บ้านภูมิ", "รพ.สต.ลำลูกบัว", "รพ.สต.เลาเต่า"];
const deptField = () => `<label>หน่วยเบิก<select name="department" style="display:block;width:100%" required>
  <option value="">เลือกหน่วยเบิก</option>${DEPTS.map((d) => `<option>${d}</option>`).join("")}</select></label>`;
const NEW_CAT = "__new__";
const cats = () =>
  [
    ...new Set([...BASE_CATS, ...items.map((i) => String(i.category).trim())]),
  ].filter(Boolean);
const catField = (
  value = "",
) => `<label>ประเภท<select name="category" style="display:block;width:100%" required>
  <option value="">เลือกประเภท</option>${cats()
    .map(
      (c) =>
        `<option ${c === String(value).trim() ? "selected" : ""}>${esc(c)}</option>`,
    )
    .join("")}
  <option value="${NEW_CAT}">+ เพิ่มประเภทใหม่</option></select></label>
  <label id="newCat" hidden>ชื่อประเภทใหม่<input name="new_category"></label>`;
const say = (text, bad) => {
  $("msg").textContent = text;
  $("msg").className = bad ? "bad" : "";
};

async function load() {
  say("กำลังโหลด…");
  try {
    [items, txs] = await Promise.all([api("getItems"), api("getTransactions")]);
    render();
    say("");
  } catch (e) {
    say("โหลดข้อมูลไม่สำเร็จ: " + e.message, true);
  }
}
function show(view) {
  document
    .querySelectorAll("section")
    .forEach((s) => (s.hidden = s.id !== view));
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.classList.toggle("on", b.dataset.view === view));
}
const field = (name, label, value = "", attrs = "required") =>
  `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;

function open(act, id) {
  const i = items.find((x) => x.item_id === id) || {};
  const info =
    field("item_name", "ชื่อสิ่งของ", i.item_name) +
    catField(i.category) +
    field("description", "รายละเอียด (ไม่บังคับ)", i.description, "") +
    field("price", "ราคา/หน่วย (บาท)", i.price || 0, 'type="number" min="0" step="any" required');
  let title,
    html,
    action,
    extra = { item_id: id };
  if (act === "add") {
    title = "เพิ่มรายการ";
    action = "addItem";
    extra = {};
    html =
      field("item_id", "รหัสสิ่งของ") +
      info +
      field(
        "quantity",
        "จำนวนเริ่มต้น",
        0,
        'type="number" min="0" step="any" required',
      );
  } else if (act === "edit") {
    title = "แก้ไข " + id;
    action = "updateItem";
    html = info;
  } else if (act === "off") {
    title = `ปิดใช้งาน ${i.item_name}?`;
    action = "deactivateItem";
    html = "<p>รายการจะถูกซ่อน แต่ประวัติยังอยู่</p>";
  } else {
    title = `${act === "IN" ? "รับเข้า" : "เบิกออก"} ${i.item_name} (คงเหลือ ${i.quantity})`;
    action = "adjustStock";
    extra.type = act;
    html =
      (act === "OUT" ? deptField() : "") +
      field(
        "amount",
        "จำนวน",
        "",
        `type="number" min="1" step="1" ${act === "OUT" ? `max="${i.quantity}"` : ""} required`,
      ) + field("note", "หมายเหตุ / เหตุผล", "", "");
  }
  // ไม่ใช้หน่วยนับแล้ว แต่ backend และชีตยังมีคอลัมน์นี้ จึงส่งค่าเดิมหรือ '-' ให้
  if (action === "addItem" || action === "updateItem")
    extra.unit = i.unit || "-";
  job = { action, extra, requestId: Date.now() + "-" + Math.random() };
  $("dt").textContent = title;
  $("fields").innerHTML = html;
  $("err").textContent = "";
  $("ok").textContent = act === "off" ? "ปิดใช้งาน" : "บันทึก";
  $("dlg").showModal();
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(
    [...new FormData(e.target)].map(([k, v]) => [k, v.trim()]),
  );
  if (data.category === NEW_CAT) {
    const name = data.new_category.replace(/\s+/g, " ");
    if (!name) {
      $("err").textContent = "กรุณากรอกชื่อประเภทใหม่";
      return;
    }
    // ถ้าชื่อซ้ำกับที่มีอยู่ (ต่างแค่ตัวพิมพ์เล็กใหญ่) ให้ใช้ชื่อเดิม
    data.category =
      cats().find((c) => c.toLowerCase() === name.toLowerCase()) || name;
  }
  delete data.new_category;
  $("ok").disabled = true;
  try {
    await api(job.action, { ...data, ...job.extra, requestId: job.requestId });
    $("dlg").close();
    await load();
  } catch (err) {
    $("err").textContent = err.message;
  }
  $("ok").disabled = false;
};
$("fields").onchange = (e) => {
  if (e.target.name !== "category") return;
  const isNew = e.target.value === NEW_CAT;
  $("newCat").hidden = !isNew;
  $("newCat").querySelector("input").required = isNew;
};
$("cancel").onclick = () => $("dlg").close();
$("add").onclick = () => open("add");
$("items").onclick = (e) => {
  const b = e.target.closest("button");
  if (b && b.dataset.act) open(b.dataset.act, b.dataset.id);
};
function jumpDash(target) {
  if (target === "stock") {
    show("stock");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (target === "bd-item" || target === "bd-cat") {
    bdMode = target === "bd-cat" ? "cat" : "item";
    const live = items.filter((i) => i.status === "active");
    renderBreakdown(
      live,
      buildCategories(live),
      live.reduce((s, i) => s + qtyOf(i), 0),
    );
    $("breakdown").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (target === "low") {
    $("low").scrollIntoView({ behavior: "smooth", block: "center" });
  }
}
$("dash").onclick = (e) => {
  const actBtn = e.target.closest("button[data-act]");
  if (actBtn) {
    open(actBtn.dataset.act, actBtn.dataset.id);
    return;
  }
  const bdTab = e.target.closest("button[data-bd]");
  if (bdTab) {
    bdMode = bdTab.dataset.bd;
    const live = items.filter((i) => i.status === "active");
    renderBreakdown(
      live,
      buildCategories(live),
      live.reduce((s, i) => s + qtyOf(i), 0),
    );
    return;
  }
  if (e.target.closest("button[data-bd-toggle]")) {
    bdExpanded = !bdExpanded;
    renderBreakdownBody();
    return;
  }
  const gotoBtn = e.target.closest("[data-goto]");
  if (gotoBtn) {
    jumpDash(gotoBtn.dataset.goto);
    return;
  }
  const jumpCard = e.target.closest("[data-jump]");
  if (jumpCard) jumpDash(jumpCard.dataset.jump);
};
$("dash").onkeydown = (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const jumpCard = e.target.closest("[data-jump]");
  if (jumpCard) {
    e.preventDefault();
    jumpDash(jumpCard.dataset.jump);
  }
};
$("breakdown").oninput = (e) => {
  if (e.target.id === "bdq") {
    bdQuery = e.target.value;
    renderBreakdownBody();
  }
};
$("breakdown").onchange = (e) => {
  if (e.target.id === "bdsort") {
    bdSort = e.target.value;
    renderBreakdownBody();
  }
};
document
  .querySelectorAll("nav button")
  .forEach((b) => (b.onclick = () => show(b.dataset.view)));
["q", "cat", "lq", "lt", "from", "to"].forEach(
  (id) => ($(id).oninput = render),
);
$("demo").hidden = !!API_URL;
show("dash");
load();
