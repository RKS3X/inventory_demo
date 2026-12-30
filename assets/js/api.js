// วาง URL ของ Apps Script Web App (ลงท้าย /exec) ที่นี่ หากเว้นว่างจะเป็นโหมดทดลอง
const API_URL =
  "https://script.google.com/macros/s/AKfycbyjSUCAxjORWiW-7mXUQBXR6ZSfnPOAi0VngnGx8HoTMgTjGhNwtjLbagnFla6vT-xkHw/exec";
const LOW_STOCK = 5;

async function api(action, data = {}) {
  if (!API_URL) return demoApi(action, data);
  // ใช้ text/plain เพื่อเลี่ยง CORS preflight ซึ่ง Apps Script ไม่รองรับ
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...data }),
  });
  const out = await res.json();
  if (!out.ok) throw new Error(out.message);
  return out.data;
}

let mem;
function demoApi(action, d) {
  const now = new Date().toISOString();
  if (!mem) {
    try {
      mem = JSON.parse(localStorage.getItem("inv"));
    } catch (e) {}
    mem = mem || {
      tx: [],
      items: [
        {
          item_id: "ITM001",
          item_name: "เก้าอี้สำนักงาน",
          category: "เฟอร์นิเจอร์",
          unit: "ตัว",
          quantity: 20,
          description: "เก้าอี้ห้องประชุม",
          status: "active",
          updated_at: now,
        },
        {
          item_id: "ITM002",
          item_name: "เมาส์ USB",
          category: "อุปกรณ์คอมพิวเตอร์",
          unit: "ตัว",
          quantity: 15,
          description: "เมาส์แบบมีสาย",
          status: "active",
          updated_at: now,
        },
      ],
    };
  }
  if (action === "getItems") return mem.items.map((i) => ({ ...i }));
  if (action === "getTransactions") return mem.tx.slice();
  const it = mem.items.find((i) => i.item_id === d.item_id);
  if (action === "addItem") {
    if (it) throw new Error("รหัสสิ่งของนี้มีอยู่แล้ว");
    mem.items.push({
      ...d,
      quantity: Number(d.quantity),
      status: "active",
      updated_at: now,
    });
  } else {
    if (!it || it.status !== "active") throw new Error("ไม่พบรายการ");
    if (action === "updateItem") Object.assign(it, d);
    if (action === "deactivateItem") it.status = "inactive";
    if (action === "adjustStock") {
      const n = Number(d.amount),
        bal = it.quantity + (d.type === "OUT" ? -n : n);
      if (!(n > 0)) throw new Error("จำนวนต้องมากกว่าศูนย์");
      if (bal < 0) throw new Error("เบิกเกินยอดคงเหลือ");
      it.quantity = bal;
      mem.tx.push({
        timestamp: now,
        item_id: it.item_id,
        item_name: it.item_name,
        transaction_type: d.type,
        quantity: n,
        balance_after: bal,
        note: d.note,
      });
    }
    it.updated_at = now;
  }
  try {
    localStorage.setItem("inv", JSON.stringify(mem));
  } catch (e) {}
}
