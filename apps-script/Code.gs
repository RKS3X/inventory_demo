// วางไฟล์นี้ใน Extensions > Apps Script ของ Spreadsheet แล้วรัน setup() หนึ่งครั้ง
const HEAD = {
  Items: ['item_id','item_name','category','unit','quantity','description','status','updated_at'],
  Transactions: ['transaction_id','timestamp','item_id','item_name','transaction_type','quantity','balance_after','note']
};

function setup() {
  Object.keys(HEAD).forEach(n => {
    const ss = SpreadsheetApp.getActive(), s = ss.getSheetByName(n) || ss.insertSheet(n);
    if (!s.getLastRow()) s.appendRow(HEAD[n]);
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    const cache = CacheService.getScriptCache();
    if (d.requestId && cache.get(d.requestId)) return json({ ok: true });
    const data = handle(d);
    SpreadsheetApp.flush();
    if (d.requestId) cache.put(d.requestId, '1', 21600);
    return json({ ok: true, data: data });
  } catch (err) {
    return json({ ok: false, message: err.message });
  } finally {
    lock.releaseLock();
  }
}

const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const sheet = n => SpreadsheetApp.getActive().getSheetByName(n);
const read = n => sheet(n).getDataRange().getValues().slice(1)
  .map(r => Object.fromEntries(HEAD[n].map((h, i) => [h, r[i]])));
// ' นำหน้า บังคับให้เป็นข้อความ กันสูตรแทรกและรักษาเลข 0 นำหน้า
const text = v => "'" + String(v == null ? '' : v).trim().slice(0, 500);
function need(v, label) {
  if (!String(v == null ? '' : v).trim()) throw new Error('กรุณากรอก' + label);
  return text(v);
}
function num(v, min) {
  const n = Number(v);
  if (String(v).trim() === '' || !isFinite(n) || n < min) throw new Error('จำนวนไม่ถูกต้อง');
  return n;
}

function handle(d) {
  if (d.action === 'getItems') return read('Items');
  if (d.action === 'getTransactions') return read('Transactions');
  const s = sheet('Items'), id = String(d.item_id || '').trim();
  const items = read('Items'), at = items.findIndex(i => String(i.item_id) === id);
  const info = () => [need(d.item_name, 'ชื่อ'), need(d.category, 'ประเภท'), need(d.unit, 'หน่วยนับ')];

  if (d.action === 'addItem') {
    if (at >= 0) throw new Error('รหัสสิ่งของนี้มีอยู่แล้ว');
    s.appendRow([need(id, 'รหัส'), ...info(), num(d.quantity, 0), text(d.description), 'active', new Date()]);
    return;
  }
  if (at < 0 || items[at].status !== 'active') throw new Error('ไม่พบรายการ');
  const r = at + 2, item = items[at];

  if (d.action === 'updateItem') {
    s.getRange(r, 2, 1, 3).setValues([info()]);
    s.getRange(r, 6).setValue(text(d.description));
  } else if (d.action === 'deactivateItem') {
    s.getRange(r, 7).setValue('inactive');
  } else if (d.action === 'adjustStock') {
    if (d.type !== 'IN' && d.type !== 'OUT') throw new Error('ประเภทรายการไม่ถูกต้อง');
    const n = num(d.amount, 0);
    if (n === 0) throw new Error('จำนวนต้องมากกว่าศูนย์');
    const bal = Number(item.quantity) + (d.type === 'IN' ? n : -n);
    if (bal < 0) throw new Error('เบิกเกินยอดคงเหลือ');
    s.getRange(r, 5).setValue(bal);
    sheet('Transactions').appendRow([Utilities.getUuid(), new Date(), text(id), text(item.item_name), d.type, n, bal, text(d.note)]);
  } else throw new Error('ไม่รู้จักคำสั่ง');
  s.getRange(r, 8).setValue(new Date());
}
