/**
 * MES SEDERHANA MANUFAKTUR HELM - Google Apps Script
 * ---------------------------------------------------
 * Prinsip: transaksi bersifat append-only. Hanya baris Status_Data = "AKTIF" yang dihitung oleh formula.
 * Koreksi = cancelTransaction() (Status_Data -> VOID + LOG_AUDIT) lalu input transaksi pengganti.
 * Seluruh validasi kuantitas memakai satu mesin ledger (ledger_) agar form, pembatalan, dan
 * "Validasi Data" menerapkan aturan yang sama.
 */

var MES = {
  SHEET: {
    PRODUK: 'MASTER_PRODUK', PROSES: 'MASTER_PROSES', OPERATOR: 'MASTER_OPERATOR', PO: 'PRODUCTION_ORDER',
    PROD: 'TRANSAKSI_PRODUKSI', MOV: 'TRANSAKSI_PERPINDAHAN', QC: 'TRANSAKSI_QC', FG: 'FINISHED_GOODS', SHIP: 'PENGIRIMAN',
    DT: 'DOWNTIME', POOL: 'STOK_BERSAMA', RS: 'LOG_REWORK_SCRAP', RSH: 'RIWAYAT_PENANGANAN', LOG: 'LOG_AUDIT', WIP: 'WIP_MONITORING', DASH: 'DASHBOARD'
  },
  KEY: { PRODUK: 'Product_ID', PROSES: 'Process_ID', OPERATOR: 'Operator_ID', PO: 'PO_ID', PROD: 'Transaction_ID',
         MOV: 'Movement_ID', QC: 'QC_ID', FG: 'FG_ID', SHIP: 'Shipment_ID', DT: 'Downtime_ID', POOL: 'Stok_ID', RS: 'RS_ID', RSH: 'Riwayat_ID', LOG: 'Log_ID' },
  // Kolom input yang ditulis script (A..Status_Data); kolom setelahnya adalah formula dan tidak disentuh.
  LAST_INPUT_COL: { PROD: 'Status_Data', MOV: 'Status_Data', QC: 'Status_Data', FG: 'Status_Data', SHIP: 'Status_Data', POOL: 'Status_Data', RS: 'Status_Data', RSH: 'Status_Data', PO: 'Keterangan', LOG: 'Detail' },
  PREFIX: { PROD: 'TRX', MOV: 'MOV', QC: 'QC', FG: 'FG', SHIP: 'SHP', POOL: 'STK', DT: 'DT', RS: 'RS', RSH: 'PNG', LOG: 'LOG' },
  P: { BUFFING: 'P01', BASECOAT: 'P02', DECAL: 'P03', TOPCOAT: 'P04', QC1: 'P05', ASSEMBLY: 'P06', QC2: 'P07', FG: 'P08', REPAIR: 'P09', REWORK: 'P10' },
  NEXT: { P01: 'P02', P02: 'P03', P03: 'P04', P04: 'P05', P05: 'P06', P06: 'P07' },   // alur NORMAL
  QC_PROC: { 'QC 1': 'P05', 'QC 2': 'P07' },
  QC_SOURCE_PROC: { 'QC 1': 'P04', 'QC 2': 'P06' },   // proses produksi yang diperiksa
  ACTIVE: 'AKTIF', VOID: 'VOID',
  PO_OPEN: ['Released', 'In Progress'],
  DUP_WINDOW_MIN: 10,
  now: function () { return new Date(); },            // dapat ditimpa saat pengujian
  user: function () {
    try { var u = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail(); return u || 'unknown'; }
    catch (e) { return 'unknown'; }
  }
};

/* ============================ MENU ============================ */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('MES Management')
    .addItem('Buat Production Order', 'menuBuatPO')
    .addSeparator()
    .addSubMenu(ui.createMenu('Input Produksi')
      .addItem('1. Buffing', 'menuInputBuffing')
      .addItem('2. Basecoat', 'menuInputBasecoat')
      .addItem('3. Decal', 'menuInputDecal')
      .addItem('4. Topcoat', 'menuInputTopcoat')
      .addItem('5. Assembly', 'menuInputAssembly'))
    .addItem('Input Perpindahan (rework)', 'menuInputPerpindahan')
    .addItem('Input QC', 'menuInputQC')
    .addItem('Penanganan Rework/Scrap', 'menuPenanganan')
    .addItem('Input Pengiriman', 'menuInputPengiriman')
    .addItem('Input Downtime', 'menuInputDowntime')
    .addSeparator()
    .addItem('Refresh Dashboard', 'updateDashboard')
    .addItem('Validasi Data', 'validateAllData')
    .addItem('Batalkan Transaksi...', 'menuBatalkan')
    .addSeparator()
    .addItem('Lihat Panduan', 'showGuide')
    .addSubMenu(ui.createMenu('Administrasi')
      .addItem('Aktifkan Trigger Otomatis (sekali)', 'installTriggers')
      .addItem('Terapkan Proteksi Range', 'applyProtections')
      .addItem('Reset Data DEMO (go-live)', 'resetDemoData')
      .addItem('Reset Semua Data (kecuali master)', 'resetSemuaData'))
    .addToUi();
}

function menuBuatPO() { showForm_('PO', 'Buat Production Order'); }
function menuInputBuffing() { showForm_('STAGE', 'Input Buffing', 'P01'); }
function menuInputBasecoat() { showForm_('STAGE', 'Input Basecoat', 'P02'); }
function menuInputDecal() { showForm_('STAGE', 'Input Decal', 'P03'); }
function menuInputTopcoat() { showForm_('STAGE', 'Input Topcoat', 'P04'); }
function menuInputAssembly() { showForm_('STAGE', 'Input Assembly', 'P06'); }
function menuInputProduksi() { showForm_('PRODUKSI', 'Input Produksi'); }
function menuInputPerpindahan() { showForm_('PERPINDAHAN', 'Input Perpindahan'); }
function menuInputQC() { showForm_('QC', 'Input QC'); }
function menuPenanganan() { showForm_('PENANGANAN', 'Penanganan Rework/Scrap'); }
function menuInputDowntime() { showForm_('DOWNTIME', 'Input Downtime'); }
function menuInputPengiriman() { showForm_('PENGIRIMAN', 'Input Pengiriman'); }
function showForm_(kind, title, proc) {
  var t = HtmlService.createTemplateFromFile('Form'); t.kind = kind; t.proc = proc || '';
  SpreadsheetApp.getUi().showModalDialog(t.evaluate().setWidth(560).setHeight(640), title);
}
function showGuide() {
  var html = HtmlService.createHtmlOutputFromFile('Panduan').setWidth(620).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Panduan MES Helm');
}
function menuBatalkan() {
  var ui = SpreadsheetApp.getUi();
  var s = ui.prompt('Batalkan transaksi', 'Sheet (TRANSAKSI_PRODUKSI / TRANSAKSI_PERPINDAHAN / TRANSAKSI_QC / PENGIRIMAN / RIWAYAT_PENANGANAN):', ui.ButtonSet.OK_CANCEL);
  if (s.getSelectedButton() !== ui.Button.OK) return;
  var i = ui.prompt('Batalkan transaksi', 'ID transaksi (mis. TRX-000012):', ui.ButtonSet.OK_CANCEL);
  if (i.getSelectedButton() !== ui.Button.OK) return;
  var a = ui.prompt('Batalkan transaksi', 'Alasan pembatalan (wajib):', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  var r = cancelTransaction(s.getResponseText().trim(), i.getResponseText().trim(), a.getResponseText());
  ui.alert(r.ok ? 'Berhasil' : 'Ditolak', r.message, ui.ButtonSet.OK);
}

/* ============================ AKSES DATA ============================ */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name) { var s = ss_().getSheetByName(name); if (!s) throw new Error('Sheet tidak ditemukan: ' + name); return s; }

function readTable_(name) {
  var sh = sheet_(name), vals = sh.getDataRange().getValues();
  var headers = vals[0].map(String), rows = [];
  for (var i = 1; i < vals.length; i++) {
    if (vals[i][0] === '' || vals[i][0] === null) continue;
    var o = { _row: i + 1 };
    for (var j = 0; j < headers.length; j++) o[headers[j]] = vals[i][j];
    rows.push(o);
  }
  return { sheet: sh, headers: headers, rows: rows };
}

/** Snapshot seluruh tabel yang dibutuhkan validasi. */
function snapshot_() {
  var S = {};
  S.produk = readTable_(MES.SHEET.PRODUK).rows; S.proses = readTable_(MES.SHEET.PROSES).rows;
  S.operator = readTable_(MES.SHEET.OPERATOR).rows; S.po = readTable_(MES.SHEET.PO).rows;
  S.prod = readTable_(MES.SHEET.PROD).rows; S.mov = readTable_(MES.SHEET.MOV).rows;
  S.qc = readTable_(MES.SHEET.QC).rows; S.fg = readTable_(MES.SHEET.FG).rows; S.ship = readTable_(MES.SHEET.SHIP).rows;
  return S;
}
function cloneSnap_(S) {
  var C = {};
  Object.keys(S).forEach(function (k) { C[k] = S[k].map(function (r) { var o = {}; for (var p in r) o[p] = r[p]; return o; }); });
  return C;
}

function nextRow_(sh, keyHeader) {
  var vals = sh.getDataRange().getValues(), h = vals[0].map(String), c = h.indexOf(keyHeader);
  var last = 1;
  for (var i = 1; i < vals.length; i++) if (vals[i][c] !== '' && vals[i][c] !== null) last = i + 1;
  return last + 1;       // baris setelah ID terakhir (abaikan baris yang hanya berisi formula)
}

function nextId_(kind) {
  var t = readTable_(MES.SHEET[kind]), key = MES.KEY[kind], max = 0;
  t.rows.forEach(function (r) { var m = String(r[key]).match(/(\d+)$/); if (m) max = Math.max(max, parseInt(m[1], 10)); });
  return MES.PREFIX[kind] + '-' + ('000000' + (max + 1)).slice(-6);
}

/** Tulis satu record ke baris kosong berikutnya (hanya kolom input; formula tidak tertimpa). */
function putRecord_(kind, rec) {
  var name = MES.SHEET[kind], sh = sheet_(name);
  var headers = sh.getDataRange().getValues()[0].map(String);
  var lastIdx = headers.indexOf(MES.LAST_INPUT_COL[kind]);
  var row = nextRow_(sh, MES.KEY[kind]);
  var arr = [];
  for (var j = 0; j <= lastIdx; j++) arr.push(rec.hasOwnProperty(headers[j]) ? rec[headers[j]] : '');
  sh.getRange(row, 1, 1, arr.length).setValues([arr]);
  var tsCol = headers.indexOf('Timestamp');
  if (tsCol >= 0) sh.getRange(row, tsCol + 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  return row;
}

/* ============================ ID & WAKTU ============================ */

function generateTransactionID() { return nextId_('PROD'); }
function generateMovementID() { return nextId_('MOV'); }
function generateQCID() { return nextId_('QC'); }
function generateFinishedGoodsID() { return nextId_('FG'); }
function generateShipmentID() { return nextId_('SHIP'); }
/** Tanggal pencatatan opsional dari form (yyyy-mm-dd). Jam mengikuti jam sekarang. Dipakai untuk simulasi. */
var MES_DATE_ = null;
function nowEff_() {
  var n = MES.now();
  if (!MES_DATE_) return n;
  return new Date(MES_DATE_[0], MES_DATE_[1] - 1, MES_DATE_[2], n.getHours(), n.getMinutes(), n.getSeconds());
}
function parseTanggal_(v) {
  var m = String(v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (!m) return null;
  var y = +m[1], mo = +m[2], da = +m[3], t = new Date(y, mo - 1, da);
  if (y < 2020 || y > 2100 || t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== da) return null;
  return [y, mo, da];
}
function autoTimestamp() { return nowEff_(); }

/* ============================ UTIL VALIDASI ============================ */

function num_(v) { return (v === '' || v === null || v === undefined) ? NaN : Number(v); }
function isInt_(v) { var n = num_(v); return !isNaN(n) && isFinite(n) && Math.floor(n) === n; }
function act_(r) { return r.Status_Data === MES.ACTIVE; }
function byId_(arr, key, id) { for (var i = 0; i < arr.length; i++) if (String(arr[i][key]) === String(id)) return arr[i]; return null; }
function sum_(arr, f) { var t = 0; arr.forEach(function (r) { t += Number(f(r)) || 0; }); return t; }

function checkQtyFields_(d, names, errs) {
  names.forEach(function (n) {
    if (!isInt_(d[n])) errs.push(n + ' harus bilangan bulat.');
    else if (num_(d[n]) < 0) errs.push(n + ' tidak boleh negatif.');
  });
}

function checkPO_(S, d, errs) {
  var po = byId_(S.po, 'PO_ID', d.PO_ID);
  if (!po) { errs.push('PO_ID tidak valid: ' + d.PO_ID); return null; }
  if (MES.PO_OPEN.indexOf(po.Status_PO) < 0) errs.push('PO ' + po.PO_ID + ' berstatus ' + po.Status_PO + ' dan tidak menerima transaksi baru (harus Released/In Progress).');
  if (String(po.Batch_ID) !== String(d.Batch_ID)) errs.push('Batch_ID ' + d.Batch_ID + ' tidak sesuai dengan PO (' + po.Batch_ID + ').');
  if (String(po.Product_ID) !== String(d.Product_ID) && !sameGroup_(S, po.Product_ID, d.Product_ID)) errs.push('Product_ID ' + d.Product_ID + ' tidak sesuai dengan PO (' + po.Product_ID + ').');
  var pr = byId_(S.produk, 'Product_ID', d.Product_ID);
  if (!pr) errs.push('Product_ID tidak ada di MASTER_PRODUK.');
  return po;
}

/** Dua Product_ID satu kelompok bila nama, varian, dan warna sama (ukuran boleh beda: ditentukan di Assembly). */
function sameGroup_(S, a, b) {
  var pa = byId_(S.produk, 'Product_ID', a), pb = byId_(S.produk, 'Product_ID', b);
  return !!pa && !!pb && pa.Nama_Produk === pb.Nama_Produk && pa.Varian === pb.Varian && pa.Warna === pb.Warna;
}

function checkOperator_(S, opId, procId, errs) {
  var op = byId_(S.operator, 'Operator_ID', opId);
  if (!op) { errs.push('Operator_ID tidak valid: ' + opId); return null; }
  if (op.Status_Aktif !== 'Aktif') errs.push('Operator ' + opId + ' tidak aktif.');
  if (procId && String(op.Process_ID) !== String(procId)) errs.push('Operator ' + opId + ' bertugas di ' + op.Process_ID + ', bukan ' + procId + '.');
  return op;
}

function isDuplicate_(rows, d, fields, tsField) {
  var now = nowEff_().getTime(), win = MES.DUP_WINDOW_MIN * 60000;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i]; if (!act_(r)) continue;
    var t = r[tsField] instanceof Date ? r[tsField].getTime() : new Date(r[tsField]).getTime();
    if (Math.abs(now - t) > win) continue;
    var same = fields.every(function (f) { return String(r[f] === undefined ? '' : r[f]) === String(d[f] === undefined ? '' : d[f]); });
    if (same) return r;
  }
  return null;
}

/* ============================ MESIN LEDGER ============================ */

/**
 * Menghitung saldo dan memverifikasi seluruh aturan kuantitas untuk satu PO.
 * Hanya baris AKTIF yang dipakai. Mengembalikan {errors[], bal{}, started, fg, wip, cands{}}.
 */
function ledger_(S, poId) {
  var P = MES.P, errs = [];
  var po = byId_(S.po, 'PO_ID', poId);
  var prod = S.prod.filter(function (r) { return act_(r) && r.PO_ID === poId; });
  var mov = S.mov.filter(function (r) { return act_(r) && r.PO_ID === poId; });
  var qc = S.qc.filter(function (r) { return act_(r) && r.PO_ID === poId; });
  var fg = S.fg.filter(function (r) { return act_(r) && r.PO_ID === poId; });
  /* Scrap (Qty_Reject) = unit dibuang: keluar dari saldo tahapan asal dan tidak lewat perpindahan. */
  var scrapBy = {}, scrapTotal = 0;
  prod.forEach(function (r) { var n = Number(r.Qty_Reject) || 0; if (n) { scrapBy[r.Process_ID] = (scrapBy[r.Process_ID] || 0) + n; scrapTotal += n; } });
  qc.forEach(function (r) { var n = Number(r.Qty_Reject) || 0, pid = MES.QC_PROC[r.QC_Stage]; if (n && pid) { scrapBy[pid] = (scrapBy[pid] || 0) + n; scrapTotal += n; } });
  var idx = {};
  prod.forEach(function (r) { idx[r.Transaction_ID] = { k: 'PROD', r: r }; });
  qc.forEach(function (r) { idx[r.QC_ID] = { k: 'QC', r: r }; });
  mov.forEach(function (r) { idx[r.Movement_ID] = { k: 'MOV', r: r }; });

  // ---- 1. Kapasitas per referensi untuk perpindahan
  var used = {}, capOf = {};
  mov.forEach(function (m) {
    var key = m.Reference_Transaction_ID + '|' + m.Movement_Type;
    used[key] = (used[key] || 0) + Number(m.Qty);
    var ref = idx[m.Reference_Transaction_ID];
    if (!ref) { errs.push('Referensi ' + m.Reference_Transaction_ID + ' (perpindahan ' + m.Movement_ID + ') tidak ditemukan/tidak aktif.'); return; }
    var src, cap, okFrom, okTo;
    if (ref.k === 'PROD') {
      src = ref.r.Process_ID; okFrom = src;
      if (m.Movement_Type === 'NORMAL') { cap = ref.r.Qty_OK; okTo = MES.NEXT[src]; }
      else if (m.Movement_Type === 'REPAIR') { cap = ref.r.Qty_Repair; okTo = P.REPAIR; }
      else if (m.Movement_Type === 'REWORK') { cap = Number(ref.r.Qty_Rework); okTo = P.REWORK; }
    } else if (ref.k === 'QC') {
      src = MES.QC_PROC[ref.r.QC_Stage]; okFrom = src;
      if (m.Movement_Type === 'NORMAL') { cap = ref.r.Qty_Pass; okTo = ref.r.QC_Stage === 'QC 1' ? P.ASSEMBLY : null; }
      else if (m.Movement_Type === 'REPAIR') { cap = ref.r.Qty_Repair; okTo = P.REPAIR; }
      else if (m.Movement_Type === 'REWORK') { cap = Number(ref.r.Qty_Rework); okTo = P.REWORK; }
    } else { // referensi perpindahan -> hanya RETURN
      var rm = ref.r;
      if (m.Movement_Type === 'RETURN' && (rm.Movement_Type === 'REPAIR' || rm.Movement_Type === 'REWORK')) { cap = rm.Qty; okFrom = rm.To_Process; okTo = P.QC1; }
    }
    if (cap === undefined || okTo === undefined || okTo === null) { errs.push('Perpindahan ' + m.Movement_ID + ': jenis/referensi tidak cocok (' + m.Movement_Type + ' dari ' + m.Reference_Transaction_ID + ').'); return; }
    if (m.From_Process !== okFrom || m.To_Process !== okTo) errs.push('Perpindahan ' + m.Movement_ID + ': alur ' + m.From_Process + '->' + m.To_Process + ' tidak sesuai referensi (seharusnya ' + okFrom + '->' + okTo + ').');
    capOf[key] = cap;
  });
  Object.keys(used).forEach(function (key) {
    if (capOf[key] !== undefined && used[key] > Number(capOf[key])) {
      var p = key.split('|'); errs.push('Perpindahan ' + p[1] + ' dari ' + p[0] + ' melebihi sisa hasil: ' + used[key] + ' > ' + capOf[key] + '.');
    }
  });

  // ---- 2. Saldo tahapan
  var recv = {}, out = {};
  mov.forEach(function (m) { recv[m.To_Process] = (recv[m.To_Process] || 0) + Number(m.Qty); out[m.From_Process] = (out[m.From_Process] || 0) + Number(m.Qty); });
  var g = function (o, k) { return o[k] || 0; };
  var started = sum_(prod.filter(function (r) { return r.Process_ID === P.BUFFING; }), function (r) { return r.Qty_Input; });
  var pass2 = sum_(qc.filter(function (r) { return r.QC_Stage === 'QC 2'; }), function (r) { return r.Qty_Pass; });
  var bal = {};
  bal.P01 = started - g(out, 'P01');
  ['P02', 'P03', 'P04', 'P05', 'P06', 'P09', 'P10'].forEach(function (s) { bal[s] = g(recv, s) - g(out, s); });
  bal.P07 = g(recv, 'P07') - g(out, 'P07') - pass2;
  Object.keys(scrapBy).forEach(function (s) { bal[s] = (bal[s] || 0) - scrapBy[s]; });
  Object.keys(bal).forEach(function (s) { if (bal[s] < 0) errs.push('Saldo tahapan ' + s + ' negatif (' + bal[s] + '): perpindahan/QC melebihi barang yang tersedia.'); });

  // ---- 3. Antrean produksi: input <= barang yang diterima
  var inp = {};
  prod.forEach(function (r) { inp[r.Process_ID] = (inp[r.Process_ID] || 0) + Number(r.Qty_Input); });
  if (po && started - scrapTotal > Number(po.Target_Produksi)) errs.push('Total input Buffing (' + started + ', dikurangi scrap ' + scrapTotal + ') melebihi Target_Produksi (' + po.Target_Produksi + ').');
  ['P02', 'P03', 'P04', 'P06'].forEach(function (s) {
    if (g(inp, s) > g(recv, s)) errs.push('Input ' + s + ' (' + g(inp, s) + ') melebihi barang yang sudah dipindahkan masuk (' + g(recv, s) + ').');
  });
  // ---- 4. QC: check <= barang tersedia di tahapan QC dan <= sisa referensi
  var chk = { 'QC 1': 0, 'QC 2': 0 }, chkRef = {};
  qc.forEach(function (q) {
    chk[q.QC_Stage] = (chk[q.QC_Stage] || 0) + Number(q.Qty_Check);
    var key = q.QC_Stage + '|' + q.Reference_Transaction_ID; chkRef[key] = (chkRef[key] || 0) + Number(q.Qty_Check);
    var ref = idx[q.Reference_Transaction_ID], cap;
    if (!ref) { errs.push('Referensi ' + q.Reference_Transaction_ID + ' (QC ' + q.QC_ID + ') tidak ditemukan/tidak aktif.'); return; }
    if (ref.k === 'PROD') {
      if (ref.r.Process_ID !== MES.QC_SOURCE_PROC[q.QC_Stage]) { errs.push(q.QC_Stage + ' ' + q.QC_ID + ' hanya boleh memeriksa hasil ' + MES.QC_SOURCE_PROC[q.QC_Stage] + ', bukan ' + ref.r.Process_ID + '.'); return; }
      cap = ref.r.Qty_OK;
    } else if (ref.k === 'MOV' && q.QC_Stage === 'QC 1' && ref.r.Movement_Type === 'RETURN' && ref.r.To_Process === 'P05') cap = ref.r.Qty;
    else { errs.push(q.QC_Stage + ' ' + q.QC_ID + ': referensi ' + q.Reference_Transaction_ID + ' tidak boleh diperiksa di tahap ini.'); return; }
    capOf['QC|' + key] = cap;
  });
  Object.keys(chkRef).forEach(function (key) {
    var cap = capOf['QC|' + key]; if (cap !== undefined && chkRef[key] > Number(cap)) errs.push('Qty_Check ' + key.replace('|', ' dari ') + ' melebihi sisa hasil: ' + chkRef[key] + ' > ' + cap + '.');
  });
  if (chk['QC 1'] > g(recv, 'P05')) errs.push('Qty_Check QC 1 (' + chk['QC 1'] + ') melebihi barang yang tersedia di QC 1 (' + g(recv, 'P05') + ').');
  if (chk['QC 2'] > g(recv, 'P07')) errs.push('Qty_Check QC 2 (' + chk['QC 2'] + ') melebihi barang yang tersedia di QC 2 (' + g(recv, 'P07') + ').');

  // ---- 5. Finished Goods
  var fgBy = {};
  fg.forEach(function (f) {
    fgBy[f.Reference_QC_ID] = (fgBy[f.Reference_QC_ID] || 0) + Number(f.Qty_FG);
    var q = idx[f.Reference_QC_ID];
    if (!q || q.k !== 'QC' || q.r.QC_Stage !== 'QC 2') errs.push('FG ' + f.FG_ID + ' harus merujuk transaksi QC 2 yang aktif.');
  });
  Object.keys(fgBy).forEach(function (id) { var q = idx[id]; if (q && q.k === 'QC' && fgBy[id] > Number(q.r.Qty_Pass)) errs.push('Finished Goods dari ' + id + ' melebihi Qty_Pass (' + fgBy[id] + ' > ' + q.r.Qty_Pass + ').'); });
  var fgTotal = sum_(fg, function (f) { return f.Qty_FG; });

  // ---- 6. Pengiriman (parsial) dari lot Finished Goods
  var ship = S.ship.filter(function (r) { return act_(r) && r.PO_ID === poId; }), shBy = {};
  ship.forEach(function (s) {
    shBy[s.FG_ID] = (shBy[s.FG_ID] || 0) + Number(s.Qty_Kirim);
    if (!(Number(s.Qty_Kirim) > 0)) errs.push('Pengiriman ' + s.Shipment_ID + ' harus berjumlah lebih dari 0.');
    if (!byId_(fg, 'FG_ID', s.FG_ID)) errs.push('Pengiriman ' + s.Shipment_ID + ' merujuk lot FG ' + s.FG_ID + ' yang tidak aktif atau bukan milik PO ini.');
  });
  Object.keys(shBy).forEach(function (id) { var f = byId_(fg, 'FG_ID', id); if (f && shBy[id] > Number(f.Qty_FG)) errs.push('Pengiriman dari lot ' + id + ' melebihi Qty_FG (' + shBy[id] + ' > ' + f.Qty_FG + ').'); });
  var shipped = sum_(ship, function (s) { return s.Qty_Kirim; });

  var wip = 0; Object.keys(bal).forEach(function (s) { wip += bal[s]; });
  return { errors: errs, bal: bal, started: started, fg: fgTotal, shipped: shipped, pass2: pass2, wip: wip, scrap: scrapTotal, scrapBy: scrapBy, diff: started - fgTotal - wip - scrapTotal, used: used, capOf: capOf, chkRef: chkRef, idx: idx, recv: recv };
}

function newErrors_(before, after) {
  var seen = {}; before.forEach(function (e) { seen[e] = true; });
  return after.filter(function (e) { return !seen[e]; });
}

/** Cek dampak penambahan/perubahan pada snapshot: kembalikan error baru milik PO terkait. */
function ledgerDelta_(S, mutate, poId) {
  var before = ledger_(S, poId).errors;
  var C = cloneSnap_(S); mutate(C);
  var L = ledger_(C, poId);
  return { errors: newErrors_(before, L.errors), ledger: L };
}

/* ============================ VALIDASI ALUR ============================ */

function validateProcessSequence(fromId, toId, type) {
  var P = MES.P;
  if (['NORMAL', 'REPAIR', 'REWORK', 'RETURN'].indexOf(type) < 0) return { ok: false, error: 'Movement_Type tidak valid: ' + type };
  if (toId === P.FG || fromId === P.FG) return { ok: false, error: 'Finished Goods hanya dihasilkan otomatis dari QC 2 Pass, bukan lewat perpindahan.' };
  if (type === 'NORMAL') {
    if (MES.NEXT[fromId] === toId) return { ok: true };
    if (toId === P.ASSEMBLY && fromId !== P.QC1) return { ok: false, error: 'Barang tidak boleh masuk Assembly sebelum lolos QC 1.' };
    return { ok: false, error: 'Alur NORMAL ' + fromId + ' -> ' + toId + ' tidak sesuai urutan proses.' };
  }
  if (type === 'REPAIR') return (toId === P.REPAIR && ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07'].indexOf(fromId) >= 0) ? { ok: true } : { ok: false, error: 'REPAIR harus dari tahapan produksi/QC menuju P09 (Repair).' };
  if (type === 'REWORK') return (toId === P.REWORK && ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07'].indexOf(fromId) >= 0) ? { ok: true } : { ok: false, error: 'REWORK harus dari tahapan produksi/QC menuju P10 (Rework).' };
  if (type === 'RETURN') return ((fromId === P.REPAIR || fromId === P.REWORK) && toId === P.QC1) ? { ok: true } : { ok: false, error: 'RETURN hanya dari Repair/Rework (P09/P10) kembali ke QC 1 (P05).' };
  return { ok: false, error: 'Alur tidak dikenal.' };
}

/* ============================ VALIDASI TRANSAKSI ============================ */

function validateProductionTransaction(d, S) {
  S = S || snapshot_(); var errs = [];
  ['PO_ID', 'Batch_ID', 'Product_ID', 'Process_ID', 'Operator_ID'].forEach(function (f) { if (!d[f]) errs.push(f + ' wajib diisi.'); });
  var Q = ['Qty_Input', 'Qty_OK', 'Qty_Repair', 'Qty_Rework', 'Qty_Reject'];
  checkQtyFields_(d, Q, errs);
  if (!errs.length && num_(d.Qty_Repair) > 0) errs.push('Repair tidak dipakai lagi. Pilih Rework (dikerjakan ulang) atau Scrap (dibuang).');
  if (errs.length) return { ok: false, errors: errs };
  if (num_(d.Qty_Input) <= 0) errs.push('Qty_Input harus lebih dari 0.');
  var outSum = num_(d.Qty_OK) + num_(d.Qty_Repair) + num_(d.Qty_Rework) + num_(d.Qty_Reject);
  if (num_(d.Qty_Input) !== outSum) errs.push('Qty_Input (' + d.Qty_Input + ') harus sama dengan total OK+Repair+Rework+Reject (' + outSum + ').');
  ['Qty_OK', 'Qty_Repair', 'Qty_Rework', 'Qty_Reject'].forEach(function (f) { if (num_(d[f]) > num_(d.Qty_Input)) errs.push(f + ' melebihi Qty_Input.'); });
  var po = checkPO_(S, d, errs);
  var pr = byId_(S.proses, 'Process_ID', d.Process_ID);
  if (!pr) errs.push('Process_ID tidak valid: ' + d.Process_ID);
  else { if (pr.Jenis_Proses !== 'Produksi') errs.push('Proses ' + d.Process_ID + ' (' + pr.Nama_Proses + ') bukan proses produksi. Gunakan Input QC / Perpindahan.'); if (pr.Status_Aktif !== 'Aktif') errs.push('Proses ' + d.Process_ID + ' tidak aktif.'); }
  checkOperator_(S, d.Operator_ID, d.Process_ID, errs);
  if (errs.length) return { ok: false, errors: errs };
  var dup = isDuplicate_(S.prod, d, ['PO_ID', 'Batch_ID', 'Process_ID', 'Operator_ID', 'Qty_Input', 'Qty_OK', 'Qty_Repair', 'Qty_Rework', 'Qty_Reject', 'Keterangan'], 'Timestamp');
  if (dup) errs.push('Transaksi duplikat: sama persis dengan ' + dup.Transaction_ID + ' dalam ' + MES.DUP_WINDOW_MIN + ' menit terakhir. Ubah Keterangan bila memang transaksi terpisah.');
  if (errs.length) return { ok: false, errors: errs };
  var cand = candidateProd_(d);
  var delta = ledgerDelta_(S, function (C) { C.prod.push(cand); }, d.PO_ID);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}
function candidateProd_(d) {
  return { Transaction_ID: '(baru)', Timestamp: nowEff_(), PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, Process_ID: d.Process_ID, Operator_ID: d.Operator_ID,
    Qty_Input: num_(d.Qty_Input), Qty_OK: num_(d.Qty_OK), Qty_Repair: num_(d.Qty_Repair), Qty_Rework: num_(d.Qty_Rework), Qty_Reject: num_(d.Qty_Reject), Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE };
}

function validateMovement(d, S) {
  S = S || snapshot_(); var errs = [];
  ['PO_ID', 'Batch_ID', 'Product_ID', 'From_Process', 'To_Process', 'Movement_Type', 'Reference_Transaction_ID', 'Operator_ID'].forEach(function (f) { if (!d[f]) errs.push(f + ' wajib diisi.'); });
  if (!isInt_(d.Qty) || num_(d.Qty) <= 0) errs.push('Qty harus bilangan bulat lebih dari 0 (tidak boleh negatif/nol).');
  if (errs.length) return { ok: false, errors: errs };
  checkPO_(S, d, errs);
  var seq = validateProcessSequence(d.From_Process, d.To_Process, d.Movement_Type); if (!seq.ok) errs.push(seq.error);
  if (d.Movement_Type === 'REPAIR') errs.push('Perpindahan ke Repair tidak dipakai lagi. Gunakan Rework.');
  checkOperator_(S, d.Operator_ID, null, errs);
  var refAll = byId_(S.prod, 'Transaction_ID', d.Reference_Transaction_ID) || byId_(S.qc, 'QC_ID', d.Reference_Transaction_ID) || byId_(S.mov, 'Movement_ID', d.Reference_Transaction_ID);
  if (!refAll) errs.push('Reference_Transaction_ID tidak ditemukan: ' + d.Reference_Transaction_ID + '.');
  else {
    if (!act_(refAll)) errs.push('Referensi ' + d.Reference_Transaction_ID + ' sudah dibatalkan.');
    if (refAll.PO_ID !== d.PO_ID) errs.push('Referensi ' + d.Reference_Transaction_ID + ' milik PO ' + refAll.PO_ID + ', bukan ' + d.PO_ID + '.');
  }
  if (errs.length) return { ok: false, errors: errs };
  var dup = isDuplicate_(S.mov, d, ['PO_ID', 'From_Process', 'To_Process', 'Movement_Type', 'Qty', 'Reference_Transaction_ID', 'Keterangan'], 'Timestamp');
  if (dup) errs.push('Perpindahan duplikat: sama persis dengan ' + dup.Movement_ID + ' dalam ' + MES.DUP_WINDOW_MIN + ' menit terakhir.');
  if (errs.length) return { ok: false, errors: errs };
  var cand = { Movement_ID: '(baru)', Timestamp: nowEff_(), PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, From_Process: d.From_Process, To_Process: d.To_Process,
    Movement_Type: d.Movement_Type, Qty: num_(d.Qty), Reference_Transaction_ID: d.Reference_Transaction_ID, Operator_ID: d.Operator_ID, Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE };
  var delta = ledgerDelta_(S, function (C) { C.mov.push(cand); }, d.PO_ID);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}

function validateQCTransaction(d, S) {
  S = S || snapshot_(); var errs = [];
  ['PO_ID', 'Batch_ID', 'Product_ID', 'QC_Stage', 'Reference_Transaction_ID', 'Operator_ID'].forEach(function (f) { if (!d[f]) errs.push(f + ' wajib diisi.'); });
  checkQtyFields_(d, ['Qty_Check', 'Qty_Pass', 'Qty_Repair', 'Qty_Rework', 'Qty_Reject'], errs);
  if (!errs.length && num_(d.Qty_Repair) > 0) errs.push('Repair tidak dipakai lagi. Pilih Rework (dikerjakan ulang) atau Scrap (dibuang).');
  if (d.QC_Stage && !MES.QC_PROC[d.QC_Stage]) errs.push('QC_Stage harus "QC 1" atau "QC 2".');
  if (errs.length) return { ok: false, errors: errs };
  if (num_(d.Qty_Check) <= 0) errs.push('Qty_Check harus lebih dari 0.');
  var sumv = num_(d.Qty_Pass) + num_(d.Qty_Repair) + num_(d.Qty_Rework) + num_(d.Qty_Reject);
  if (num_(d.Qty_Check) !== sumv) errs.push('Qty_Check (' + d.Qty_Check + ') harus sama dengan Pass+Repair+Rework+Reject (' + sumv + ').');
  checkPO_(S, d, errs);
  checkOperator_(S, d.Operator_ID, MES.QC_PROC[d.QC_Stage], errs);
  var ref = byId_(S.prod, 'Transaction_ID', d.Reference_Transaction_ID) || byId_(S.mov, 'Movement_ID', d.Reference_Transaction_ID);
  if (!ref) errs.push('Reference_Transaction_ID tidak ditemukan: ' + d.Reference_Transaction_ID + '.');
  else if (!act_(ref)) errs.push('Referensi ' + d.Reference_Transaction_ID + ' sudah dibatalkan.');
  else if (ref.PO_ID !== d.PO_ID) errs.push('Referensi ' + d.Reference_Transaction_ID + ' milik PO ' + ref.PO_ID + '.');
  if (errs.length) return { ok: false, errors: errs };
  var dup = isDuplicate_(S.qc, d, ['PO_ID', 'QC_Stage', 'Reference_Transaction_ID', 'Qty_Check', 'Qty_Pass', 'Qty_Repair', 'Qty_Rework', 'Qty_Reject', 'Keterangan'], 'Timestamp');
  if (dup) errs.push('Transaksi QC duplikat: sama persis dengan ' + dup.QC_ID + ' dalam ' + MES.DUP_WINDOW_MIN + ' menit terakhir.');
  if (errs.length) return { ok: false, errors: errs };
  var cand = { QC_ID: '(baru)', Timestamp: nowEff_(), PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, QC_Stage: d.QC_Stage, Reference_Transaction_ID: d.Reference_Transaction_ID,
    Qty_Check: num_(d.Qty_Check), Qty_Pass: num_(d.Qty_Pass), Qty_Repair: num_(d.Qty_Repair), Qty_Rework: num_(d.Qty_Rework), Qty_Reject: num_(d.Qty_Reject), Operator_ID: d.Operator_ID, Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE };
  var delta = ledgerDelta_(S, function (C) { C.qc.push(cand); }, d.PO_ID);
  return { ok: delta.errors.length === 0, errors: delta.errors };
}

/* ============================ SUBMIT (dipanggil form) ============================ */

function withLock_(fn, d) {
  var lock = LockService.getDocumentLock(); lock.waitLock(30000);
  var prev = MES_DATE_;
  try {
    if (d && d.Tanggal) {
      var pt = parseTanggal_(d.Tanggal);
      if (!pt) return fail_(['Tanggal tidak valid: ' + d.Tanggal + '. Pilih tanggal dari kalender.']);
      MES_DATE_ = pt;
    }
    return fn();
  } finally { MES_DATE_ = prev; lock.releaseLock(); }
}
function fail_(errs) { return { ok: false, message: 'DITOLAK:\n- ' + errs.join('\n- '), errors: errs }; }

/** Tulis satu transaksi produksi (tanpa kunci). Mengembalikan {ok,id} atau {ok:false,errors}. */
function writeProd_(d) {
  var S = snapshot_(), v = validateProductionTransaction(d, S);
  if (!v.ok) return { ok: false, errors: v.errors };
  var id = generateTransactionID();
  putRecord_('PROD', { Transaction_ID: id, Timestamp: autoTimestamp(), PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, Process_ID: d.Process_ID, Operator_ID: d.Operator_ID,
    Qty_Input: num_(d.Qty_Input), Qty_OK: num_(d.Qty_OK), Qty_Repair: num_(d.Qty_Repair), Qty_Rework: num_(d.Qty_Rework), Qty_Reject: num_(d.Qty_Reject), Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE });
  logRS_(S, { tahap: procName_(S, d.Process_ID), po: d.PO_ID, batch: d.Batch_ID, product: d.Product_ID, ref: id, rw: num_(d.Qty_Rework), rj: num_(d.Qty_Reject), alasanRw: d.AlasanRework, cara_rw: d.PenangananRework, alasanRj: d.AlasanScrap, cara_rj: d.PenangananScrap, catatan: d.Keterangan, op: d.Operator_ID });
  refreshPoStatus_(d.PO_ID);
  return { ok: true, id: id };
}
function submitProduction(d) {
  return withLock_(function () {
    var r = writeProd_(d);
    return r.ok ? { ok: true, id: r.id, message: 'Tersimpan: ' + r.id } : fail_(r.errors);
  }, d);
}

function writeMov_(d) {
  var S = snapshot_(), v = validateMovement(d, S);
  if (!v.ok) return { ok: false, errors: v.errors };
  var id = generateMovementID();
  putRecord_('MOV', { Movement_ID: id, Timestamp: autoTimestamp(), PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, From_Process: d.From_Process, To_Process: d.To_Process,
    Movement_Type: d.Movement_Type, Qty: num_(d.Qty), Reference_Transaction_ID: d.Reference_Transaction_ID, Operator_ID: d.Operator_ID, Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE });
  refreshPoStatus_(d.PO_ID);
  return { ok: true, id: id };
}
function submitMovement(d) {
  return withLock_(function () {
    var r = writeMov_(d);
    if (r.ok && d.Movement_Type === 'RETURN') autoRsFromReturn_(r.id, d);
    return r.ok ? { ok: true, id: r.id, message: 'Tersimpan: ' + r.id } : fail_(r.errors);
  }, d);
}

function submitQC(d) {
  return withLock_(function () {
    var S = snapshot_(), v = validateQCTransaction(d, S);
    var e0 = v.ok ? [] : v.errors.slice(); rsCheck_(d, num_(d.Qty_Rework), num_(d.Qty_Reject), e0);
    if (e0.length) return fail_(e0);
    var id = generateQCID(), ts = autoTimestamp();
    putRecord_('QC', { QC_ID: id, Timestamp: ts, PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: d.Product_ID, QC_Stage: d.QC_Stage, Reference_Transaction_ID: d.Reference_Transaction_ID,
      Qty_Check: num_(d.Qty_Check), Qty_Pass: num_(d.Qty_Pass), Qty_Repair: num_(d.Qty_Repair), Qty_Rework: num_(d.Qty_Rework), Qty_Reject: num_(d.Qty_Reject), Operator_ID: d.Operator_ID, Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE });
    logRS_(S, { tahap: d.QC_Stage, po: d.PO_ID, batch: d.Batch_ID, product: d.Product_ID, ref: id, rw: num_(d.Qty_Rework), rj: num_(d.Qty_Reject), alasanRw: d.AlasanRework, cara_rw: d.PenangananRework, alasanRj: d.AlasanScrap, cara_rj: d.PenangananScrap, catatan: d.Keterangan, op: d.Operator_ID });
    var msg = 'Tersimpan: ' + id, fgId = null;
    if (d.QC_Stage === 'QC 2' && num_(d.Qty_Pass) > 0) fgId = createFinishedGoods_(id, d, num_(d.Qty_Pass), ts);
    if (fgId) msg += ' | Finished Goods otomatis: ' + fgId;
    refreshPoStatus_(d.PO_ID);
    return { ok: true, id: id, fgId: fgId, message: msg };
  }, d);
}

/** Finished Goods hanya dibuat dari QC 2 Pass, tepat satu kali per QC_ID. */
function createFinishedGoods_(qcId, d, qty, ts) {
  var exist = readTable_(MES.SHEET.FG).rows.filter(function (f) { return act_(f) && f.Reference_QC_ID === qcId; });
  if (exist.length) throw new Error('Finished Goods untuk ' + qcId + ' sudah ada (' + exist[0].FG_ID + '). Pembuatan ganda ditolak.');
  var id = generateFinishedGoodsID();
  var pid = d.Product_ID, asm = readTable_(MES.SHEET.PROD).rows.filter(function (r) { return r.Transaction_ID === d.Reference_Transaction_ID; })[0];
  if (asm && asm.Product_ID) pid = asm.Product_ID; /* ukuran FG = ukuran yang dicatat di Assembly */
  putRecord_('FG', { FG_ID: id, Timestamp: ts, PO_ID: d.PO_ID, Batch_ID: d.Batch_ID, Product_ID: pid, Qty_FG: qty, Reference_QC_ID: qcId, Produk: productLabel_({ produk: readTable_(MES.SHEET.PRODUK).rows }, pid), Keterangan: 'Otomatis dari QC 2 Pass', Status_Data: MES.ACTIVE });
  return id;
}


/* ============================ DOWNTIME ============================ */

/* ============================ REWORK & SCRAP: ALASAN, PENANGANAN, RIWAYAT ============================ */

var RS_DEFAULT_ = {
  Rework_Alasan: ['Permukaan kasar / perlu amplas ulang', 'Cat tidak rata', 'Cat bergelembung / kawah', 'Debu atau kotoran menempel', 'Decal bergeser / bergelembung', 'Warna tidak sesuai', 'Goresan ringan', 'Perakitan kurang rapat / salah pasang', 'Lainnya (isi di Keterangan)'],
  Rework_Penanganan: ['Amplas ulang', 'Cat ulang', 'Poles', 'Ganti decal', 'Rakit ulang / ganti komponen', 'Bersihkan', 'Lainnya (isi di Keterangan)'],
  Scrap_Alasan: ['Retak / pecah', 'Cacat bodi tidak dapat diperbaiki', 'Cat rusak berat', 'Decal rusak tidak bisa diganti', 'Warna salah tidak bisa diperbaiki', 'Terjatuh / rusak saat penanganan', 'Lainnya (isi di Keterangan)'],
  Scrap_Penanganan: ['Dibuang ke limbah', 'Dijual sebagai afkir', 'Didaur ulang', 'Dikembalikan ke supplier', 'Lainnya (isi di Keterangan)']
};
/** Daftar pilihan dari sheet MASTER_ALASAN (bisa diedit); jika sheet belum ada dipakai daftar bawaan. */
function rsLists_() {
  var out = {}; Object.keys(RS_DEFAULT_).forEach(function (k) { out[k] = RS_DEFAULT_[k].slice(); });
  var sh = ss_().getSheetByName('MASTER_ALASAN'); if (!sh) return out;
  var v = sh.getDataRange().getValues(), h = v[0].map(String);
  Object.keys(RS_DEFAULT_).forEach(function (k) {
    var c = h.indexOf(k); if (c < 0) return; var list = [];
    for (var i = 1; i < v.length; i++) { var x = String(v[i][c] === undefined ? '' : v[i][c]).trim(); if (x && list.indexOf(x) < 0) list.push(x); }
    if (list.length) out[k] = list;
  });
  return out;
}
function getRsOptions() { return rsLists_(); }
function getPenangananData() { return { items: getRsOpen('Scrap'), rs: rsLists_() }; }

/** Alasan dan cara penanganan wajib bila ada rework atau scrap. d.AlasanRework/PenangananRework/AlasanScrap/PenangananScrap */
function rsCheck_(d, rw, rj, errs) {
  if (rw > 0) { if (!d.AlasanRework) errs.push('Pilih alasan rework.'); if (!d.PenangananRework) errs.push('Pilih cara penanganan rework.'); }
  if (rj > 0) { if (!d.AlasanScrap) errs.push('Pilih alasan scrap.'); if (!d.PenangananScrap) errs.push('Pilih rencana penanganan scrap.'); }
}
/** Catat rework/scrap ke LOG_REWORK_SCRAP (satu baris per jenis, per transaksi sumber). */
function logRS_(S, o) {
  var ids = [], po = o.po, prodLabel = o.product ? productLabel_(S, o.product) : '';
  [['Rework', o.rw, o.alasanRw, o.cara_rw], ['Scrap', o.rj, o.alasanRj, o.cara_rj]].forEach(function (x) {
    if (!(x[1] > 0)) return;
    var id = nextId_('RS');
    putRecord_('RS', { RS_ID: id, Timestamp: autoTimestamp(), Jenis: x[0], Tahap: o.tahap, PO_ID: po || '', Batch_ID: o.batch || '', Product_ID: o.product || '', Produk: prodLabel,
      Referensi_ID: o.ref || '', Qty: x[1], Alasan: x[2] || '(tidak dicatat)', Cara_Penanganan: x[3] || '(tidak dicatat)', Catatan: o.catatan || '', Operator_ID: o.op || '', Status_Data: MES.ACTIVE });
    ids.push(id);
  });
  return ids;
}
function rsRows_() { return readTable_(MES.SHEET.RS).rows.filter(act_); }
function rsDone_(rsId, hist) { return sum_(hist.filter(function (h) { return act_(h) && h.RS_ID === rsId; }), function (h) { return h.Qty_Selesai; }); }
/** Item rework/scrap yang masih terbuka, dengan sisa unit. */
function getRsOpen(jenis) {
  var hist = readTable_(MES.SHEET.RSH).rows, S = snapshot_(), out = [];
  rsRows_().forEach(function (r) {
    if (jenis && r.Jenis !== jenis) return;
    var sisa = Number(r.Qty) - rsDone_(r.RS_ID, hist); if (sisa <= 0) return;
    out.push({ id: r.RS_ID, jenis: r.Jenis, tahap: r.Tahap, po: r.PO_ID, qty: sisa, alasan: r.Alasan, cara: r.Cara_Penanganan, ref: r.Referensi_ID,
      label: r.Jenis + ' | ' + r.Tahap + ' | ' + (r.Produk || 'stok bersama (tanpa PO)') + ' | ' + r.Alasan + ' | sisa ' + sisa + ' unit | ' + fmtTs_(r.Timestamp) });
  });
  return out;
}
/** Selesaikan penanganan (terutama scrap): catat riwayat progres. d = {Tanggal, RS_ID, Qty, Hasil, Catatan, Operator_ID} */
function submitPenanganan(d) {
  return withLock_(function () {
    var errs = [], rs = rsRows_().filter(function (r) { return r.RS_ID === d.RS_ID; })[0];
    if (!rs) return fail_(['Item tidak ditemukan atau sudah dibatalkan.']);
    var hist = readTable_(MES.SHEET.RSH).rows, sisa = Number(rs.Qty) - rsDone_(rs.RS_ID, hist), q = num_(d.Qty);
    if (!isInt_(d.Qty) || q <= 0) errs.push('Jumlah harus bilangan bulat lebih dari 0.');
    else if (q > sisa) errs.push('Jumlah (' + q + ') melebihi sisa yang belum ditangani (' + sisa + ' unit).');
    if (!d.Hasil || !String(d.Hasil).trim()) errs.push('Pilih/isi hasil penanganan.');
    if (rs.Jenis === 'Rework') errs.push('Rework selesai otomatis saat unitnya dikembalikan ke QC 1 lewat Input Perpindahan.');
    if (errs.length) return fail_(errs);
    var id = nextId_('RSH');
    putRecord_('RSH', { Riwayat_ID: id, Timestamp: autoTimestamp(), RS_ID: rs.RS_ID, Qty_Selesai: q, Hasil_Penanganan: String(d.Hasil).trim(), Catatan: d.Catatan || '', Operator_ID: d.Operator_ID || '', Ref_Movement_ID: '', Status_Data: MES.ACTIVE });
    return { ok: true, id: id, message: 'Tersimpan: ' + q + ' unit ' + rs.Jenis.toLowerCase() + ' selesai ditangani (' + String(d.Hasil).trim() + '). Sisa ' + (sisa - q) + ' unit.' };
  }, d);
}
/** Saat unit rework dikembalikan ke QC 1 (RETURN), progres rework otomatis dicatat selesai. */
function autoRsFromReturn_(mvId, mv) {
  var S = snapshot_(), rwMov = byId_(S.mov, 'Movement_ID', mv.Reference_Transaction_ID); if (!rwMov || rwMov.Movement_Type !== 'REWORK') return;
  var src = rwMov.Reference_Transaction_ID, hist = readTable_(MES.SHEET.RSH).rows, left = Number(mv.Qty);
  rsRows_().filter(function (r) { return r.Jenis === 'Rework' && r.Referensi_ID === src; }).forEach(function (r) {
    if (left <= 0) return; var sisa = Number(r.Qty) - rsDone_(r.RS_ID, hist), a = Math.min(sisa, left); if (a <= 0) return; left -= a;
    putRecord_('RSH', { Riwayat_ID: nextId_('RSH'), Timestamp: autoTimestamp(), RS_ID: r.RS_ID, Qty_Selesai: a, Hasil_Penanganan: 'Selesai di-rework, kembali ke QC 1', Catatan: '', Operator_ID: mv.Operator_ID || '', Ref_Movement_ID: mvId, Status_Data: MES.ACTIVE });
  });
}
/** Batalkan baris log/riwayat yang bergantung pada transaksi sumber yang dibatalkan. */
function voidRsFor_(srcId, mvId) {
  var vo = function (kind, rows) { var sh = sheet_(MES.SHEET[kind]), c = sh.getDataRange().getValues()[0].indexOf('Status_Data') + 1; rows.forEach(function (r) { sh.getRange(r._row, c).setValue(MES.VOID); }); };
  if (mvId) { vo('RSH', readTable_(MES.SHEET.RSH).rows.filter(function (h) { return act_(h) && h.Ref_Movement_ID === mvId; })); return; }
  var rs = rsRows_().filter(function (r) { return r.Referensi_ID === srcId; }), ids = rs.map(function (r) { return r.RS_ID; });
  vo('RSH', readTable_(MES.SHEET.RSH).rows.filter(function (h) { return act_(h) && ids.indexOf(h.RS_ID) >= 0; })); vo('RS', rs);
}

var DT_CAUSES_ = ['Kerusakan Mesin', 'Setup / Changeover', 'Material Habis', 'Listrik Padam', 'Tidak Ada Operator', 'Maintenance', 'Lainnya'];

/** Daftar tahap (dengan nama, tanpa ID untuk pengguna) dan penyebab untuk form Downtime. */
function getDowntimeOptions() {
  var P = readTable_(MES.SHEET.PROSES).rows;
  return {
    procs: P.filter(function (p) { return (p.Jenis_Proses === 'Produksi' || p.Jenis_Proses === 'QC') && p.Status_Aktif === 'Aktif'; })
      .sort(function (a, b) { return a.Urutan_Proses - b.Urutan_Proses; }).map(function (p) { return { id: p.Process_ID, name: p.Nama_Proses }; }),
    causes: DT_CAUSES_
  };
}

function parseJam_(v) {
  var m = String(v === undefined || v === null ? '' : v).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  var h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** Menulis satu baris hanya pada kolom yang ada di rec (kolom formula di antaranya tidak tertimpa). */
function putRecordCols_(kind, rec) {
  var sh = sheet_(MES.SHEET[kind]), headers = sh.getDataRange().getValues()[0].map(String);
  var row = nextRow_(sh, MES.KEY[kind]), cols = [];
  headers.forEach(function (h, i) { if (rec.hasOwnProperty(h)) cols.push(i); });
  var a = 0;
  while (a < cols.length) {
    var b = a; while (b + 1 < cols.length && cols[b + 1] === cols[b] + 1) b++;
    var arr = []; for (var k = a; k <= b; k++) arr.push(rec[headers[cols[k]]]);
    sh.getRange(row, cols[a] + 1, 1, arr.length).setValues([arr]);
    a = b + 1;
  }
  return { row: row, headers: headers, sheet: sh };
}

function submitDowntime(d) {
  return withLock_(function () {
    var errs = [], P = readTable_(MES.SHEET.PROSES).rows;
    var tgl = d.Tanggal ? parseTanggal_(d.Tanggal) : null;
    if (!tgl) { var n = nowEff_(); tgl = [n.getFullYear(), n.getMonth() + 1, n.getDate()]; }
    var pr = byId_(P, 'Process_ID', d.Process_ID);
    if (!pr || pr.Status_Aktif !== 'Aktif' || (pr.Jenis_Proses !== 'Produksi' && pr.Jenis_Proses !== 'QC')) errs.push('Pilih tahap produksi atau QC yang mengalami downtime.');
    var m1 = parseJam_(d.Jam_Mulai), m2 = parseJam_(d.Jam_Selesai);
    if (m1 === null) errs.push('Jam mulai belum diisi atau formatnya salah (contoh 09:10).');
    if (m2 === null) errs.push('Jam selesai belum diisi atau formatnya salah (contoh 09:55).');
    if (m1 !== null && m2 !== null && m1 === m2) errs.push('Jam mulai dan jam selesai sama; durasi downtime tidak boleh 0 menit.');
    if (DT_CAUSES_.indexOf(d.Penyebab) < 0) errs.push('Pilih penyebab downtime dari daftar.');
    if (errs.length) return fail_(errs);
    var dur = ((m2 - m1) % 1440 + 1440) % 1440;
    var tglDate = new Date(tgl[0], tgl[1] - 1, tgl[2]);
    var mesin = String(d.Nama_Mesin || '').trim();
    var dup = readTable_(MES.SHEET.DT).rows.filter(function (r) {
      var rd = r.Tanggal instanceof Date ? r.Tanggal : new Date(r.Tanggal);
      return !isNaN(rd) && rd.getFullYear() === tgl[0] && rd.getMonth() === tgl[1] - 1 && rd.getDate() === tgl[2] && String(r.Process_ID) === String(d.Process_ID)
        && Math.round(Number(r.Jam_Mulai) * 1440) === m1 && Math.round(Number(r.Jam_Selesai) * 1440) === m2 && String(r.Nama_Mesin || '') === mesin;
    })[0];
    if (dup) return fail_(['Downtime duplikat: sama persis dengan ' + dup.Downtime_ID + '.']);
    var id = nextId_('DT');
    var w = putRecordCols_('DT', { Downtime_ID: id, Tanggal: tglDate, Process_ID: d.Process_ID, Nama_Mesin: mesin, Jam_Mulai: m1 / 1440, Jam_Selesai: m2 / 1440, Penyebab: d.Penyebab, Keterangan: d.Keterangan || '' });
    var H = w.headers, sh = w.sheet, r = w.row;
    var fmt = function (h, f) { var c = H.indexOf(h); if (c >= 0) sh.getRange(r, c + 1).setNumberFormat(f); };
    fmt('Tanggal', 'yyyy-mm-dd'); fmt('Jam_Mulai', 'hh:mm'); fmt('Jam_Selesai', 'hh:mm');
    var cd = H.indexOf('Durasi_Menit'), cn = H.indexOf('Nama_Proses'), L = function (i) { return String.fromCharCode(65 + i); };
    if (cd >= 0 && sh.getRange(r, cd + 1).getValue() === '') sh.getRange(r, cd + 1).setFormula('=IF(OR(' + L(H.indexOf('Jam_Mulai')) + r + '="",' + L(H.indexOf('Jam_Selesai')) + r + '=""),"",ROUND(MOD(' + L(H.indexOf('Jam_Selesai')) + r + '-' + L(H.indexOf('Jam_Mulai')) + r + ',1)*1440,0))');
    if (cn >= 0 && sh.getRange(r, cn + 1).getValue() === '') sh.getRange(r, cn + 1).setFormula('=IF(' + L(H.indexOf('Process_ID')) + r + '="","",IFERROR(INDEX(MASTER_PROSES!$B:$B,MATCH(' + L(H.indexOf('Process_ID')) + r + ',MASTER_PROSES!$A:$A,0)),"?"))');
    return { ok: true, id: id, message: 'Tersimpan: ' + id + ' | ' + pr.Nama_Proses + ' | ' + dur + ' menit (' + Math.floor(m1 / 60) + ':' + ('0' + m1 % 60).slice(-2) + ' - ' + Math.floor(m2 / 60) + ':' + ('0' + m2 % 60).slice(-2) + ') | ' + d.Penyebab };
  }, d);
}

/* ============================ PENGIRIMAN ============================ */

/** Pengiriman parsial dari satu lot Finished Goods. Stok lot = Qty_FG - total pengiriman AKTIF. */
function validateShipment(d, S) {
  var errs = [];
  if (!isInt_(d.Qty_Kirim) || num_(d.Qty_Kirim) <= 0) errs.push('Jumlah kirim harus bilangan bulat lebih dari 0.');
  if (!d.Tujuan || !String(d.Tujuan).trim()) errs.push('Tujuan pengiriman (pelanggan/tujuan) wajib diisi.');
  var fg = byId_(S.fg, 'FG_ID', d.FG_ID);
  if (!fg) errs.push('Lot Finished Goods tidak ditemukan: ' + d.FG_ID + '.');
  else if (!act_(fg)) errs.push('Lot ' + d.FG_ID + ' sudah dibatalkan.');
  if (errs.length) return { ok: false, errors: errs };
  var shipped = sum_(S.ship.filter(function (s) { return act_(s) && s.FG_ID === d.FG_ID; }), function (s) { return s.Qty_Kirim; });
  var avail = Number(fg.Qty_FG) - shipped;
  if (num_(d.Qty_Kirim) > avail) errs.push('Jumlah kirim (' + d.Qty_Kirim + ') melebihi stok tersedia pada lot ini (' + avail + ' dari ' + fg.Qty_FG + ' unit).');
  var dup = isDuplicate_(S.ship, d, (d.Dokumen_Ref && String(d.Dokumen_Ref).trim()) ? ['FG_ID', 'Qty_Kirim', 'Tujuan', 'Dokumen_Ref', 'Keterangan'] : ['FG_ID', 'Qty_Kirim', 'Tujuan', 'Keterangan'], 'Timestamp');
  if (dup) errs.push('Pengiriman duplikat: sama persis dengan ' + dup.Shipment_ID + ' dalam ' + MES.DUP_WINDOW_MIN + ' menit terakhir.');
  return { ok: errs.length === 0, errors: errs, fg: fg, avail: avail };
}

function submitShipment(d) {
  return withLock_(function () {
    var S = snapshot_(), v = validateShipment(d, S);
    if (!v.ok) return fail_(v.errors);
    var id = generateShipmentID(), fg = v.fg;
    putRecord_('SHIP', { Shipment_ID: id, Timestamp: autoTimestamp(), FG_ID: fg.FG_ID, PO_ID: fg.PO_ID, Product_ID: fg.Product_ID, Produk: productLabel_(S, fg.Product_ID),
      Qty_Kirim: num_(d.Qty_Kirim), Tujuan: String(d.Tujuan).trim(), Dokumen_Ref: d.Dokumen_Ref || '', Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE });
    return { ok: true, id: id, message: 'Tersimpan: ' + id + ' | sisa stok lot ini ' + (v.avail - num_(d.Qty_Kirim)) + ' unit' };
  }, d);
}

/**
 * Satu pengiriman (satu surat jalan) berisi beberapa produk/lot sekaligus.
 * d = {Tujuan, Dokumen_Ref, Keterangan, Items:[{FG_ID, Qty_Kirim}, ...]}
 * Semua baris divalidasi dulu; jika satu saja gagal, tidak ada yang disimpan.
 * Setiap lot menjadi satu baris PENGIRIMAN; semuanya berbagi Tujuan dan Dokumen_Ref yang sama.
 */
function submitShipmentBatch(d) {
  return withLock_(function () {
    var S = snapshot_(), errs = [], merged = {}, order = [];
    var items = (d && d.Items) || [];
    if (!items.length) return fail_(['Pilih minimal satu produk yang dikirim.']);
    items.forEach(function (it) {
      if (!it || !it.FG_ID) { errs.push('Ada baris pengiriman yang belum memilih produk.'); return; }
      if (!merged[it.FG_ID]) { merged[it.FG_ID] = 0; order.push(it.FG_ID); }
      merged[it.FG_ID] += isInt_(it.Qty_Kirim) ? num_(it.Qty_Kirim) : NaN;
    });
    if (errs.length) return fail_(errs);
    var checks = order.map(function (fgId) {
      var q = merged[fgId];
      var v = validateShipment({ FG_ID: fgId, Qty_Kirim: q, Tujuan: d.Tujuan, Dokumen_Ref: d.Dokumen_Ref, Keterangan: d.Keterangan }, S);
      if (!v.ok) {
        var f = byId_(S.fg, 'FG_ID', fgId), nm = f ? productLabel_(S, f.Product_ID) : fgId;
        v.errors.forEach(function (e) { errs.push(nm + ': ' + e); });
      }
      return { fgId: fgId, qty: q, v: v };
    });
    if (errs.length) return fail_(errs);
    var ids = [], lines = [], doc = d.Dokumen_Ref && String(d.Dokumen_Ref).trim() ? String(d.Dokumen_Ref).trim() : '';
    checks.forEach(function (c, i) {
      var fg = c.v.fg, sid = generateShipmentID();
      ids.push(sid);
      if (!doc && order.length > 1) doc = 'KRM-' + sid;
      putRecord_('SHIP', { Shipment_ID: sid, Timestamp: autoTimestamp(), FG_ID: fg.FG_ID, PO_ID: fg.PO_ID, Product_ID: fg.Product_ID, Produk: productLabel_(S, fg.Product_ID),
        Qty_Kirim: c.qty, Tujuan: String(d.Tujuan).trim(), Dokumen_Ref: doc, Keterangan: d.Keterangan || '', Status_Data: MES.ACTIVE });
      lines.push(productLabel_(S, fg.Product_ID) + ': ' + c.qty + ' unit (sisa lot ' + (c.v.avail - c.qty) + ')');
    });
    return { ok: true, ids: ids, dokumen: doc, message: 'Tersimpan ' + ids.length + ' produk' + (doc ? ' | dokumen ' + doc : '') + ' | ' + ids.join(', ') + '\n- ' + lines.join('\n- ') };
  }, d);
}

/** Daftar lot FG yang masih punya stok, dengan produk/varian/warna/ukuran dan riwayat kirim. */
function getShipmentOptions() {
  var S = snapshot_(), out = [];
  S.fg.filter(act_).forEach(function (f) {
    var sh = sum_(S.ship.filter(function (s) { return act_(s) && s.FG_ID === f.FG_ID; }), function (s) { return s.Qty_Kirim; });
    var rem = Number(f.Qty_FG) - sh;
    if (rem > 0) out.push({ id: f.FG_ID, qty: rem, label: productLabel_(S, f.Product_ID) + ' | lot ' + fmtTs_(f.Timestamp) + ' | tersedia ' + rem + ' dari ' + f.Qty_FG + ' unit' + (sh > 0 ? ' (sudah dikirim ' + sh + ')' : '') });
  });
  out.sort(function (a, b) { return a.label < b.label ? -1 : a.label > b.label ? 1 : 0; });
  return out;
}

/* ============================ PRODUCTION ORDER ============================ */

/** ID PO mengikuti pola yang sudah dipakai di sheet (mis. PO-01 -> PO-02). */
function generatePOID_() {
  var rows = readTable_(MES.SHEET.PO).rows, max = 0, width = 2, prefix = 'PO-';
  rows.forEach(function (r) {
    var id = String(r.PO_ID), m = id.match(/^(.*?)(\d+)$/);
    if (m) { var n = parseInt(m[2], 10); if (n >= max) { max = n; width = Math.max(width, m[2].length); prefix = m[1]; } }
  });
  return prefix + ('000000' + (max + 1)).slice(-width);
}
function parseDate_(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
/** Buat PO dari pilihan produk (nama/varian/warna/ukuran); Product_ID dan PO_ID diisi otomatis. */
function submitPO(d) {
  return withLock_(function () {
    var S = snapshot_(), errs = [];
    var prod = S.produk.filter(function (p) { return p.Product_ID === d.Product_ID; })[0];
    if (!prod && d.Nama_Produk) {
      /* PO per warna akhir: ukuran ditentukan di Assembly, jadi produk pertama (aktif) dari kelompok yang sama dipakai sebagai acuan. */
      prod = S.produk.filter(function (p) { return p.Status_Aktif === 'Aktif' && p.Nama_Produk === d.Nama_Produk && p.Varian === d.Varian && p.Warna === d.Warna; })[0];
      if (prod) d.Product_ID = prod.Product_ID;
    }
    if (!prod) errs.push('Produk belum dipilih atau tidak ditemukan.');
    else if (prod.Status_Aktif !== 'Aktif') errs.push('Produk ' + productLabel_(S, prod.Product_ID) + ' tidak aktif.');
    if (!d.Batch_ID || !String(d.Batch_ID).trim()) errs.push('Batch wajib diisi.');
    if (!isInt_(d.Target_Produksi) || num_(d.Target_Produksi) <= 0) errs.push('Target produksi harus bilangan bulat lebih dari 0.');
    var mulai = parseDate_(d.Tanggal_Mulai), dl = parseDate_(d.Deadline);
    if (!mulai) errs.push('Tanggal mulai wajib diisi.');
    if (!dl) errs.push('Deadline wajib diisi.');
    if (mulai && dl && dl < mulai) errs.push('Deadline tidak boleh sebelum tanggal mulai.');
    var st = d.Status_PO === 'Draft' ? 'Draft' : 'Released';
    if (!errs.length) {
      var dup = S.po.filter(function (p) { return p.Status_PO !== 'Cancelled' && (p.Product_ID === d.Product_ID || sameGroup_(S, p.Product_ID, d.Product_ID)) && String(p.Batch_ID) === String(d.Batch_ID).trim(); })[0];
      if (dup) errs.push('Sudah ada PO ' + dup.PO_ID + ' untuk produk dan batch yang sama.');
    }
    if (errs.length) return fail_(errs);
    var id = generatePOID_();
    var prio = parseInt(d.Prioritas, 10); if (!(prio >= 1 && prio <= 99)) prio = '';
    var poRow = putRecord_('PO', { PO_ID: id, Tanggal_PO: autoTimestamp(), Product_ID: prod.Product_ID, Batch_ID: String(d.Batch_ID).trim(), Target_Produksi: num_(d.Target_Produksi),
      Tanggal_Mulai: mulai, Deadline: dl, Status_PO: st, Keterangan: d.Keterangan || '' });
    if (prio !== '') { var poSh = sheet_(MES.SHEET.PO), pc = poSh.getDataRange().getValues()[0].map(String).indexOf('Prioritas (opsional)'); if (pc >= 0) poSh.getRange(poRow, pc + 1).setValue(prio); }
    appendLog_('CREATE_PO', MES.SHEET.PO, id, 'PO dibuat lewat form', productLabel_(S, prod.Product_ID) + ' | batch ' + String(d.Batch_ID).trim() + ' | target ' + num_(d.Target_Produksi));
    return { ok: true, id: id, message: 'PO tersimpan: ' + id + '\n' + productLabel_(S, prod.Product_ID) + ' | batch ' + String(d.Batch_ID).trim() + ' | target ' + num_(d.Target_Produksi) + ' unit | status ' + st + (prio !== '' ? ' | prioritas ' + prio : '') };
  });
}

/* ============================ TAHAPAN TANPA PILIH PO (ALOKASI OTOMATIS) ============================ */

var GROUP_SIZE = 'Semua ukuran';
/**
 * Identitas produk terbentuk bertahap. Buffing, Basecoat, dan Decal dicatat sebagai STOK BERSAMA
 * (belum atas nama PO) supaya hasilnya bisa dipakai PO mana pun yang cocok. PO baru terikat di Topcoat,
 * karena di situ warna akhir (doff/glossy) ditentukan. Ukuran ditentukan di Assembly.
 */
var STAGE_CFG = {
  P01: { name: 'Buffing', pool: 'Buffing' },
  P02: { name: 'Basecoat', pool: 'Basecoat', pickLabel: 'Cat dasar' },
  P03: { name: 'Decal', pool: 'Decal', pickLabel: 'Decal yang dipasang' },
  P04: { name: 'Topcoat', bind: true, pickLabel: 'Warna akhir', prev: 'P03' },
  P06: { name: 'Assembly', pickLabel: 'Warna akhir', size: true, prev: 'P05' }
};

/** MASTER_WARNA: Nama_Produk, Varian, Warna -> Cat_Dasar, Kelompok_Decal. */
function warnaMap_() {
  var m = {}, sh = ss_().getSheetByName('MASTER_WARNA'); if (!sh) return m;
  readTable_('MASTER_WARNA').rows.forEach(function (r) { m[r.Nama_Produk + '|' + r.Varian + '|' + r.Warna] = { cat: String(r.Cat_Dasar), decal: String(r.Kelompok_Decal) }; });
  return m;
}
function poGroup_(S, po) {
  var p = byId_(S.produk, 'Product_ID', po.Product_ID); if (!p) return null;
  return { nama: p.Nama_Produk, varian: p.Varian, warna: p.Warna, key: p.Nama_Produk + '|' + p.Varian + '|' + p.Warna, pick: p.Varian + '|' + p.Warna };
}
function sizesOf_(S) {
  var by = {};
  S.produk.forEach(function (p) { if (p.Status_Aktif !== 'Aktif' || p.Ukuran === GROUP_SIZE) return; var k = p.Varian + '|' + p.Warna; (by[k] = by[k] || []); if (by[k].indexOf(p.Ukuran) < 0) by[k].push(p.Ukuran); });
  return by;
}
function stageOperators_(S, proc) {
  return S.operator.filter(function (o) { return o.Status_Aktif === 'Aktif' && o.Process_ID === proc; }).map(function (o) { return { id: o.Operator_ID, name: o.Nama_Operator }; });
}

/** ---- STOK BERSAMA ---- */
function poolRows_() { return readTable_(MES.SHEET.POOL).rows.filter(act_); }
/** Saldo stok bersama: buf (hasil Buffing), cat[cat dasar], decal[kelompok decal]. */
function poolStock_(rows) {
  rows = rows || poolRows_();
  var tot = function (tahap, f, pred) { return sum_(rows.filter(function (r) { return r.Tahap === tahap && (!pred || pred(r)); }), function (r) { return r[f]; }); };
  var st = { buf: tot('Buffing', 'Qty_OK') - tot('Basecoat', 'Qty_Input'), cat: {}, decal: {} };
  rows.forEach(function (r) {
    if (r.Tahap === 'Basecoat' && st.cat[r.Kunci] === undefined) st.cat[r.Kunci] = tot('Basecoat', 'Qty_OK', function (x) { return x.Kunci === r.Kunci; }) - tot('Decal', 'Qty_Input', function (x) { return x.Cat_Dasar === r.Kunci; });
    if (r.Tahap === 'Decal' && st.decal[r.Kunci] === undefined) st.decal[r.Kunci] = tot('Decal', 'Qty_OK', function (x) { return x.Kunci === r.Kunci; }) - tot('Topcoat', 'Qty_Input', function (x) { return x.Kunci === r.Kunci; });
  });
  rows.forEach(function (r) { if (r.Tahap === 'Decal' && st.cat[r.Cat_Dasar] === undefined) st.cat[r.Cat_Dasar] = 0 - tot('Decal', 'Qty_Input', function (x) { return x.Cat_Dasar === r.Cat_Dasar; }); });
  return st;
}
function poolUnits_(st) { var t = st.buf; Object.keys(st.cat).forEach(function (k) { t += st.cat[k]; }); Object.keys(st.decal).forEach(function (k) { t += st.decal[k]; }); return t; }
function lastPoolOp_(rows, tahap, kunci) {
  var c = rows.filter(function (r) { return r.Tahap === tahap && (kunci === undefined || r.Kunci === kunci); }); return c.length ? c[c.length - 1].Operator_ID : '';
}
function startedOf_(S, poId) { return sum_(S.prod.filter(function (r) { return act_(r) && r.PO_ID === poId && r.Process_ID === 'P01'; }), function (r) { return r.Qty_Input; }); }
function scrapOf_(S, poId) { return sum_(S.prod.filter(function (r) { return act_(r) && r.PO_ID === poId; }), function (r) { return r.Qty_Reject; }) + sum_(S.qc.filter(function (r) { return act_(r) && r.PO_ID === poId; }), function (r) { return r.Qty_Reject; }); }
/** Sisa yang boleh dimulai: target dikurangi yang sudah dimulai, ditambah scrap (unit yang dibuang boleh diganti). */
function poRemain_(S, po) { return Math.max(0, Number(po.Target_Produksi) - (startedOf_(S, po.PO_ID) - scrapOf_(S, po.PO_ID))); }
function groupOf_(S, W, po) { var g = poGroup_(S, po); return g && W[g.key] ? W[g.key] : null; }
/** Sisa kebutuhan semua PO terbuka (target dikurangi yang sudah terikat), sebelum dikurangi stok bersama. */
function openDemand_(S, W, filterFn) {
  var t = 0; S.po.forEach(function (p) { if (MES.PO_OPEN.indexOf(p.Status_PO) >= 0 && (!filterFn || filterFn(p, groupOf_(S, W, p)))) t += poRemain_(S, p); }); return t;
}
function writePool_(rec) {
  var id = nextId_('POOL'); rec.Stok_ID = id; rec.Timestamp = autoTimestamp(); rec.Status_Data = MES.ACTIVE; putRecord_('POOL', rec); return id;
}

function getStageOptions(proc) {
  var cfg = STAGE_CFG[proc], S = snapshot_(), W = warnaMap_(), PR = poolRows_(), st = poolStock_(PR);
  var out = { title: 'Input ' + cfg.name, pickLabel: cfg.pickLabel || '', operators: stageOperators_(S, proc), choices: [], sizes: {}, defects: proc !== 'P01', rework: !cfg.pool, rs: rsLists_(), size: !!cfg.size, sisa: 0, tanpaMapping: [] };
  if (proc === 'P01') { out.sisa = Math.max(0, openDemand_(S, W) - poolUnits_(st)); out.info = 'Sisa kebutuhan semua PO aktif yang belum punya stok: ' + out.sisa + ' pcs. Buffing tidak dibedakan produk.'; return out; }
  if (proc === 'P02') {
    var cats = []; S.po.forEach(function (p) { var g = groupOf_(S, W, p); if (g && MES.PO_OPEN.indexOf(p.Status_PO) >= 0 && cats.indexOf(g.cat) < 0) cats.push(g.cat); });
    out.choices = cats.map(function (c) { return { value: c, label: c + ' (stok Buffing menunggu: ' + Math.max(0, st.buf) + ' pcs)', tersedia: Math.max(0, st.buf) }; });
    return out;
  }
  if (proc === 'P03') {
    var seen = {}; S.po.forEach(function (p) {
      var g = groupOf_(S, W, p); if (!g || MES.PO_OPEN.indexOf(p.Status_PO) < 0 || seen[g.decal]) return; seen[g.decal] = 1;
      var av = Math.max(0, st.cat[g.cat] || 0), need = Math.max(0, openDemand_(S, W, function (q, qg) { return qg && qg.decal === g.decal; }) - Math.max(0, st.decal[g.decal] || 0));
      out.choices.push({ value: g.decal, label: g.decal + ' (cat ' + g.cat + ' menunggu: ' + av + ' pcs, kebutuhan: ' + need + ')', tersedia: Math.min(av, need) });
    }); return out;
  }
  var pos = S.po.filter(function (p) { return MES.PO_OPEN.indexOf(p.Status_PO) >= 0; });
  if (proc === 'P04') {
    var seen2 = {}; pos.forEach(function (p) {
      var g = poGroup_(S, p); if (!g) return; if (!W[g.key]) { if (out.tanpaMapping.indexOf(g.varian + ' - ' + g.warna) < 0) out.tanpaMapping.push(g.varian + ' - ' + g.warna); return; }
      if (seen2[g.pick]) return; seen2[g.pick] = 1;
      var av = Math.max(0, st.decal[W[g.key].decal] || 0), need = openDemand_(S, W, function (q, qg) { return poGroup_(S, q).pick === g.pick; });
      out.choices.push({ value: g.pick, label: g.varian + ' - ' + g.warna + ' (decal menunggu: ' + av + ', kebutuhan: ' + need + ')', tersedia: Math.min(av, need) });
    }); return out;
  }
  // P06 Assembly
  var idx = {};
  pos.forEach(function (p) {
    var g = poGroup_(S, p); if (!g) return;
    var av = sum_(sourceRefs_(S, proc, p.PO_ID), function (x) { return x.qty; });
    if (!idx.hasOwnProperty(g.pick)) { idx[g.pick] = out.choices.length; out.choices.push({ value: g.pick, label: g.varian + ' - ' + g.warna, tersedia: 0 }); }
    out.choices[idx[g.pick]].tersedia += av;
  });
  out.choices.forEach(function (c) { c.label += ' (menunggu: ' + c.tersedia + ' pcs)'; });
  out.sizes = sizesOf_(S);
  return out;
}

/** Unit yang menunggu Assembly (lolos QC 1) per PO: [{ref, qty}] */
function sourceRefs_(S, proc, poId) {
  var L = ledger_(S, poId), out = [];
  Object.keys(L.idx).forEach(function (id) {
    var e = L.idx[id]; if (!(e.k === 'QC' && e.r.QC_Stage === 'QC 1')) return;
    var rem = Number(e.r.Qty_Pass) - (L.used[id + '|NORMAL'] || 0); if (rem > 0) out.push({ ref: id, qty: rem });
  });
  return out;
}

/**
 * Satu input untuk satu tahap, tanpa memilih PO atau ID.
 * Buffing/Basecoat/Decal masuk stok bersama. Topcoat mengikat stok ke PO (warna akhir) sesuai prioritas,
 * dan pada saat itu riwayat Buffing-Basecoat-Decal dicatat ke PO tersebut agar laporan per PO lengkap.
 * d = {Proc, Operator_ID, Pilih, Ukuran, Qty, Repair, Rework, Reject, Keterangan}
 */
function submitStage(d) {
  return withLock_(function () {
    var proc = d.Proc, cfg = STAGE_CFG[proc]; if (!cfg) return fail_(['Tahap tidak dikenal.']);
    var S = snapshot_(), W = warnaMap_(), errs = [], q = num_(d.Qty);
    var rp = num_(d.Repair || 0), rw = num_(d.Rework || 0), rj = num_(d.Reject || 0);
    if (!d.Operator_ID) errs.push('Pilih operator.');
    if (cfg.pickLabel && !d.Pilih) errs.push('Pilih ' + cfg.pickLabel.toLowerCase() + '.');
    if (cfg.size && !d.Ukuran) errs.push('Pilih ukuran.');
    if (!isInt_(d.Qty) || q <= 0) errs.push('Jumlah harus bilangan bulat lebih dari 0.');
    if (proc === 'P01') { rp = rw = rj = 0; }
    else if (!isInt_(rp) || !isInt_(rw) || !isInt_(rj) || rp < 0 || rw < 0 || rj < 0) errs.push('Rework dan scrap harus bilangan bulat, tidak boleh negatif.');
    else if (rp > 0) errs.push('Repair tidak dipakai lagi. Pilih Rework (dikerjakan ulang) atau Scrap (dibuang).');
    else if (cfg.pool && rw > 0) errs.push('Pada ' + cfg.name + ' hanya ada scrap (unit dibuang). Pengerjaan ulang dilakukan di tempat dan tidak perlu dicatat.');
    else if (rp + rw + rj > q) errs.push('Rework + scrap melebihi jumlah dikerjakan.');
    if (!errs.length) rsCheck_(d, rw, rj, errs);
    var op = d.Operator_ID ? byId_(S.operator, 'Operator_ID', d.Operator_ID) : null;
    if (op && String(op.Process_ID) !== proc) errs.push('Operator ' + d.Operator_ID + ' bertugas di ' + op.Process_ID + ', bukan ' + cfg.name + '.');
    if (errs.length) return fail_(errs);
    var PR = poolRows_(), st = poolStock_(PR), ok = q - rp - rw - rj;

    /* ---- stok bersama ---- */
    if (cfg.pool) {
      var kunci = '', cat = '';
      if (proc === 'P01') {
        var need = Math.max(0, openDemand_(S, W) - poolUnits_(st));
        if (ok > need) return fail_(['Jumlah (' + ok + ') melebihi sisa kebutuhan semua PO aktif yang belum punya stok (' + need + ' pcs).']);
      } else if (proc === 'P02') {
        kunci = cat = String(d.Pilih);
        if (q > st.buf) return fail_(['Jumlah (' + q + ') melebihi stok hasil Buffing yang menunggu (' + Math.max(0, st.buf) + ' pcs).']);
      } else {
        kunci = String(d.Pilih); var gm = null;
        S.po.forEach(function (p) { var g = groupOf_(S, W, p); if (g && g.decal === kunci) gm = g; });
        if (!gm) return fail_(['Decal ' + kunci + ' tidak punya PO aktif.']);
        cat = gm.cat;
        var av = st.cat[cat] || 0;
        if (q > av) return fail_(['Jumlah (' + q + ') melebihi stok cat dasar ' + cat + ' yang menunggu (' + Math.max(0, av) + ' pcs).']);
        var dem = openDemand_(S, W, function (qq, qg) { return qg && qg.decal === kunci; }) - Math.max(0, st.decal[kunci] || 0);
        if (ok > dem) return fail_(['Jumlah OK (' + ok + ') melebihi kebutuhan PO aktif untuk ' + kunci + ' (' + Math.max(0, dem) + ' pcs).']);
      }
      var id = writePool_({ Tahap: cfg.pool, Kunci: kunci, Cat_Dasar: cat, Qty_Input: q, Qty_OK: ok, Qty_Reject: rj, Operator_ID: d.Operator_ID, Keterangan: d.Keterangan || '' });
      if (rj > 0) logRS_(S, { tahap: cfg.name, ref: id, rw: 0, rj: rj, alasanRj: d.AlasanScrap, cara_rj: d.PenangananScrap, catatan: d.Keterangan, op: d.Operator_ID });
      return { ok: true, ids: [id], message: cfg.name + ' tersimpan di stok bersama: ' + ok + ' pcs OK' + (rj ? ', ' + rj + ' scrap' : '') + '.' };
    }

    /* ---- Topcoat: ikat stok ke PO (warna akhir) ---- */
    if (cfg.bind) {
      var plan = [], rem = q, gk = null, avail = 0;
      var cands = S.po.filter(function (p) { var g = poGroup_(S, p); return MES.PO_OPEN.indexOf(p.Status_PO) >= 0 && g && g.pick === String(d.Pilih); });
      cands.forEach(function (p) { var g = groupOf_(S, W, p); if (g) gk = g; });
      if (!cands.length) return fail_(['Tidak ada PO aktif untuk warna akhir itu.']);
      if (!gk) return fail_(['Warna ini belum ada di sheet MASTER_WARNA.']);
      avail = Math.max(0, st.decal[gk.decal] || 0);
      if (q > avail) return fail_(['Jumlah (' + q + ') melebihi stok Decal (' + gk.decal + ') yang menunggu (' + avail + ' pcs).']);
      var rank = planRank_();
      cands.sort(function (a, b) { var ra = rank[a.PO_ID] !== undefined ? rank[a.PO_ID] : 100000 + a._row, rb = rank[b.PO_ID] !== undefined ? rank[b.PO_ID] : 100000 + b._row; return ra - rb; });
      cands.forEach(function (p) { if (rem <= 0) return; var a = Math.min(rem, poRemain_(S, p)); if (a > 0) { plan.push({ po: p, qty: a }); rem -= a; } });
      if (rem > 0) return fail_(['Jumlah (' + q + ') melebihi kebutuhan PO aktif untuk warna ini (' + (q - rem) + ' pcs).']);
      var bindId = writePool_({ Tahap: 'Topcoat', Kunci: gk.decal, Cat_Dasar: gk.cat, Qty_Input: q, Qty_OK: 0, Qty_Reject: 0, Operator_ID: d.Operator_ID, Keterangan: 'Diikat ke PO di Topcoat' });
      var done = [bindId], rR = rp, rW = rw, rJ = rj, opB = lastPoolOp_(PR, 'Buffing'), opC = lastPoolOp_(PR, 'Basecoat', gk.cat), opD = lastPoolOp_(PR, 'Decal', gk.decal);
      var steps = [['P01', opB], ['P02', opC], ['P03', opD]];
      for (var i = 0; i < plan.length; i++) {
        var po = plan[i].po, a3 = plan[i].qty, x1 = Math.min(rR, a3), x2 = Math.min(rW, a3 - x1), x3 = Math.min(rJ, a3 - x1 - x2); rR -= x1; rW -= x2; rJ -= x3;
        var base = { PO_ID: po.PO_ID, Batch_ID: po.Batch_ID, Product_ID: po.Product_ID }, tag = 'Alokasi dari stok bersama (' + bindId + ')', prevRef = null;
        for (var k = 0; k < steps.length; k++) {
          if (prevRef) { var mv = writeMov_({ PO_ID: base.PO_ID, Batch_ID: base.Batch_ID, Product_ID: base.Product_ID, From_Process: steps[k - 1][0], To_Process: steps[k][0], Movement_Type: 'NORMAL', Reference_Transaction_ID: prevRef, Qty: a3, Operator_ID: steps[k][1], Keterangan: tag }); if (!mv.ok) return fail_(['Sebagian sudah tersimpan: ' + done.join(', ')].concat(mv.errors)); done.push(mv.id); }
          var pr = writeProd_({ PO_ID: base.PO_ID, Batch_ID: base.Batch_ID, Product_ID: base.Product_ID, Process_ID: steps[k][0], Operator_ID: steps[k][1], Qty_Input: a3, Qty_OK: a3, Qty_Repair: 0, Qty_Rework: 0, Qty_Reject: 0, Keterangan: tag });
          if (!pr.ok) return fail_(['Sebagian sudah tersimpan: ' + done.join(', ')].concat(pr.errors)); done.push(pr.id); prevRef = pr.id;
        }
        var mv2 = writeMov_({ PO_ID: base.PO_ID, Batch_ID: base.Batch_ID, Product_ID: base.Product_ID, From_Process: 'P03', To_Process: 'P04', Movement_Type: 'NORMAL', Reference_Transaction_ID: prevRef, Qty: a3, Operator_ID: d.Operator_ID, Keterangan: tag });
        if (!mv2.ok) return fail_(['Sebagian sudah tersimpan: ' + done.join(', ')].concat(mv2.errors)); done.push(mv2.id);
        var tp = writeProd_({ PO_ID: base.PO_ID, Batch_ID: base.Batch_ID, Product_ID: base.Product_ID, Process_ID: 'P04', Operator_ID: d.Operator_ID, Qty_Input: a3, Qty_OK: a3 - x1 - x2 - x3, Qty_Repair: x1, Qty_Rework: x2, Qty_Reject: x3, Keterangan: d.Keterangan || '', AlasanRework: d.AlasanRework, PenangananRework: d.PenangananRework, AlasanScrap: d.AlasanScrap, PenangananScrap: d.PenangananScrap });
        if (!tp.ok) return fail_(['Sebagian sudah tersimpan: ' + done.join(', ')].concat(tp.errors)); done.push(tp.id);
        /* Hasil OK tetap di Topcoat (WIP) sampai dipindahkan ke QC 1 lewat Input Perpindahan. */
      }
      var S3 = snapshot_();
      return { ok: true, ids: done, message: 'Topcoat tersimpan: ' + q + ' pcs diikat ke PO sesuai rencana dan sekarang berstatus sedang di Topcoat (WIP). Setelah selesai/kering, pindahkan ke QC 1 lewat Input Perpindahan.\n- ' + plan.map(function (x) { return productLabel_(S3, x.po.Product_ID).replace(/ - [^-]+$/, '') + ' (batch ' + x.po.Batch_ID + '): ' + x.qty + ' pcs'; }).join('\n- ') };
    }

    /* ---- Assembly (ukuran), seperti sebelumnya ---- */
    var plan2 = [], rem2 = q;
    S.po.filter(function (p) { var g = poGroup_(S, p); return MES.PO_OPEN.indexOf(p.Status_PO) >= 0 && g && g.pick === String(d.Pilih); }).sort(function (a, b) { var r = planRank_(); return (r[a.PO_ID] !== undefined ? r[a.PO_ID] : 100000 + a._row) - (r[b.PO_ID] !== undefined ? r[b.PO_ID] : 100000 + b._row); }).forEach(function (p) {
      if (rem2 <= 0) return;
      var tot = 0, pieces = [];
      sourceRefs_(S, proc, p.PO_ID).forEach(function (r) { var left = rem2 - tot; if (left <= 0) return; var a2 = Math.min(r.qty, left); pieces.push({ ref: r.ref, qty: a2 }); tot += a2; });
      if (tot > 0) { plan2.push({ po: p, qty: tot, pieces: pieces }); rem2 -= tot; }
    });
    if (rem2 > 0) return fail_(['Jumlah (' + q + ') melebihi yang menunggu di Assembly untuk pilihan ini (' + (q - rem2) + ' pcs). Pastikan QC 1 sudah dicatat dan pilihan benar.']);
    var prodFor = function (po) {
      var g = poGroup_(S, po), row = S.produk.filter(function (x) { return x.Nama_Produk === g.nama && x.Varian === g.varian && x.Warna === g.warna && x.Ukuran === d.Ukuran && x.Status_Aktif === 'Aktif'; })[0];
      return row ? row.Product_ID : null;
    };
    for (var kk = 0; kk < plan2.length; kk++) if (!prodFor(plan2[kk].po)) return fail_(['Ukuran ' + d.Ukuran + ' belum ada di MASTER_PRODUK untuk ' + productLabel_(S, plan2[kk].po.Product_ID) + '.']);
    var rR2 = rp, rW2 = rw, rJ2 = rj, done2 = [];
    for (var ii = 0; ii < plan2.length; ii++) {
      var po2 = plan2[ii].po, b3 = plan2[ii].qty, y1 = Math.min(rR2, b3), y2 = Math.min(rW2, b3 - y1), y3 = Math.min(rJ2, b3 - y1 - y2); rR2 -= y1; rW2 -= y2; rJ2 -= y3;
      for (var j = 0; j < plan2[ii].pieces.length; j++) {
        var pc = plan2[ii].pieces[j];
        var m = writeMov_({ PO_ID: po2.PO_ID, Batch_ID: po2.Batch_ID, Product_ID: po2.Product_ID, From_Process: 'P05', To_Process: 'P06', Movement_Type: 'NORMAL', Reference_Transaction_ID: pc.ref, Qty: pc.qty, Operator_ID: d.Operator_ID, Keterangan: 'Otomatis dari Input Assembly' });
        if (!m.ok) return fail_((done2.length ? ['Sebagian sudah tersimpan: ' + done2.join(', ')] : []).concat(m.errors)); done2.push(m.id);
      }
      var r = writeProd_({ PO_ID: po2.PO_ID, Batch_ID: po2.Batch_ID, Product_ID: prodFor(po2), Process_ID: 'P06', Operator_ID: d.Operator_ID, Qty_Input: b3, Qty_OK: b3 - y1 - y2 - y3, Qty_Repair: y1, Qty_Rework: y2, Qty_Reject: y3, Keterangan: d.Keterangan || '', AlasanRework: d.AlasanRework, PenangananRework: d.PenangananRework, AlasanScrap: d.AlasanScrap, PenangananScrap: d.PenangananScrap });
      if (!r.ok) return fail_((done2.length ? ['Sebagian sudah tersimpan: ' + done2.join(', ')] : []).concat(r.errors)); done2.push(r.id);
      if (b3 - y1 - y2 - y3 > 0) { var m4 = writeMov_({ PO_ID: po2.PO_ID, Batch_ID: po2.Batch_ID, Product_ID: prodFor(po2), From_Process: 'P06', To_Process: 'P07', Movement_Type: 'NORMAL', Reference_Transaction_ID: r.id, Qty: b3 - y1 - y2 - y3, Operator_ID: d.Operator_ID, Keterangan: 'Otomatis dari Input Assembly' }); if (!m4.ok) return fail_(['Sebagian sudah tersimpan: ' + done2.join(', ')].concat(m4.errors)); done2.push(m4.id); }
    }
    var S2 = snapshot_();
    return { ok: true, ids: done2, message: 'Assembly tersimpan: ' + q + ' pcs dibagi ke ' + plan2.length + ' PO sesuai rencana.\n- ' + plan2.map(function (x) { return productLabel_(S2, prodFor(x.po)) + ' (batch ' + x.po.Batch_ID + '): ' + x.qty + ' pcs'; }).join('\n- ') };
  }, d);
}

function planRank_() {
  var rank = {};
  try {
    var sh = ss_().getSheetByName('HITUNG_JADWAL');
    if (sh) { var v = sh.getDataRange().getValues(); for (var i = 1; i < v.length; i++) { if (v[i][0] !== '' && typeof v[i][13] === 'number') rank[String(v[i][0])] = v[i][13]; } }
  } catch (e) {}
  return rank;
}
function orderedOpenPOs_(S, filterFn) {
  var rank = planRank_();
  return S.po.filter(function (p) { return MES.PO_OPEN.indexOf(p.Status_PO) >= 0 && (!filterFn || filterFn(p)); })
    .sort(function (a, b) { var ra = rank[a.PO_ID] !== undefined ? rank[a.PO_ID] : 100000 + a._row, rb = rank[b.PO_ID] !== undefined ? rank[b.PO_ID] : 100000 + b._row; return ra - rb; });
}

/* ============================ STATUS PO ============================ */

function refreshPoStatus_(poId) {
  var S = snapshot_(), po = byId_(S.po, 'PO_ID', poId); if (!po) return;
  var L = ledger_(S, poId), cur = po.Status_PO, next = cur;
  if (cur === 'Released' && L.started > 0) next = 'In Progress';
  if ((cur === 'Released' || cur === 'In Progress') && L.fg >= Number(po.Target_Produksi) && L.wip === 0) next = 'Completed';
  if (cur === 'Completed' && !(L.fg >= Number(po.Target_Produksi) && L.wip === 0)) next = 'In Progress';
  if (next !== cur) {
    var sh = sheet_(MES.SHEET.PO), col = sh.getDataRange().getValues()[0].indexOf('Status_PO') + 1;
    sh.getRange(po._row, col).setValue(next);
    appendLog_('STATUS_PO', MES.SHEET.PO, poId, 'Perubahan status otomatis', cur + ' -> ' + next);
  }
  return next;
}

/* ============================ AUDIT & PEMBATALAN ============================ */

function appendLog_(aksi, sheetName, recId, alasan, detail) {
  putRecord_('LOG', { Log_ID: nextId_('LOG'), Timestamp: MES.now(), User: MES.user(), Aksi: aksi, Sheet: sheetName, Record_ID: recId, Alasan: alasan || '', Detail: detail || '' });
}

/**
 * Membatalkan transaksi (tanpa menghapus baris). Syarat: alasan wajib; pembatalan tidak boleh
 * membuat saldo/referensi turunan menjadi tidak konsisten (batalkan transaksi turunan lebih dulu).
 */
function cancelTransaction(sheetName, recordId, reason) {
  return withLock_(function () {
    var map = { TRANSAKSI_PRODUKSI: 'PROD', TRANSAKSI_PERPINDAHAN: 'MOV', TRANSAKSI_QC: 'QC', PENGIRIMAN: 'SHIP' };
    if (sheetName === MES.SHEET.FG) return { ok: false, message: 'DITOLAK: Finished Goods dibatalkan lewat pembatalan transaksi QC 2 sumbernya.' };
    if (sheetName === MES.SHEET.RSH) {
      if (!reason || !String(reason).trim()) return { ok: false, message: 'DITOLAK: alasan pembatalan wajib diisi.' };
      var h0 = readTable_(MES.SHEET.RSH).rows.filter(function (x) { return x.Riwayat_ID === recordId; })[0];
      if (!h0 || h0.Status_Data !== MES.ACTIVE) return { ok: false, message: 'DITOLAK: riwayat ' + recordId + ' tidak ditemukan atau sudah dibatalkan.' };
      if (h0.Ref_Movement_ID) return { ok: false, message: 'DITOLAK: riwayat ini otomatis dari perpindahan ' + h0.Ref_Movement_ID + '. Batalkan perpindahan itu.' };
      var s0 = sheet_(MES.SHEET.RSH); s0.getRange(h0._row, s0.getDataRange().getValues()[0].indexOf('Status_Data') + 1).setValue(MES.VOID);
      appendLog_('CANCEL', sheetName, recordId, String(reason).trim(), 'Status AKTIF -> VOID; RS=' + h0.RS_ID);
      return { ok: true, message: recordId + ' dibatalkan.' };
    }
    var kind = map[sheetName]; if (!kind) return { ok: false, message: 'DITOLAK: sheet tidak dapat dibatalkan: ' + sheetName };
    if (!reason || !String(reason).trim()) return { ok: false, message: 'DITOLAK: alasan pembatalan wajib diisi.' };
    var S = snapshot_(), key = MES.KEY[kind], t = byId_(S[kind.toLowerCase()], key, recordId);
    if (!t) return { ok: false, message: 'DITOLAK: ID ' + recordId + ' tidak ditemukan di ' + sheetName + '.' };
    if (t.Status_Data !== MES.ACTIVE) return { ok: false, message: 'DITOLAK: ' + recordId + ' berstatus ' + t.Status_Data + ' (sudah dibatalkan).' };
    var fgs = [];
    if (kind === 'QC') fgs = S.fg.filter(function (f) { return act_(f) && f.Reference_QC_ID === recordId; });
    for (var i = 0; i < fgs.length; i++) {
      var sp = S.ship.filter(function (s) { return act_(s) && s.FG_ID === fgs[i].FG_ID; });
      if (sp.length) return { ok: false, message: 'DITOLAK: lot Finished Goods ' + fgs[i].FG_ID + ' sudah memiliki pengiriman (' + sp.map(function (s) { return s.Shipment_ID; }).join(', ') + '). Batalkan pengirimannya terlebih dulu.' };
    }
    var delta = ledgerDelta_(S, function (C) {
      byId_(C[kind.toLowerCase()], key, recordId).Status_Data = MES.VOID;
      C.fg.forEach(function (f) { if (f.Reference_QC_ID === recordId) f.Status_Data = MES.VOID; });
    }, t.PO_ID);
    if (delta.errors.length) return { ok: false, message: 'DITOLAK: pembatalan membuat data tidak konsisten. Batalkan transaksi turunan terlebih dulu.\n- ' + delta.errors.join('\n- '), errors: delta.errors };
    var sh = sheet_(sheetName), col = sh.getDataRange().getValues()[0].indexOf('Status_Data') + 1;
    sh.getRange(t._row, col).setValue(MES.VOID);
    fgs.forEach(function (f) { var fsh = sheet_(MES.SHEET.FG), fc = fsh.getDataRange().getValues()[0].indexOf('Status_Data') + 1; fsh.getRange(f._row, fc).setValue(MES.VOID); appendLog_('CANCEL', MES.SHEET.FG, f.FG_ID, 'Otomatis: QC 2 sumber ' + recordId + ' dibatalkan', 'Qty_FG=' + f.Qty_FG); });
    if (kind === 'PROD' || kind === 'QC') voidRsFor_(recordId);
    if (kind === 'MOV' && t.Movement_Type === 'RETURN') voidRsFor_(null, recordId);
    appendLog_('CANCEL', sheetName, recordId, String(reason).trim(), 'Status AKTIF -> VOID; PO=' + t.PO_ID);
    refreshPoStatus_(t.PO_ID);
    return { ok: true, message: recordId + ' dibatalkan. Catat transaksi pengganti dengan Keterangan "Pengganti ' + recordId + '".' };
  });
}

/* ============================ OPSI FORM (label ramah operator, tanpa kode) ============================ */

function procName_(S, id) { var p = byId_(S.proses, 'Process_ID', id); return p ? p.Nama_Proses : id; }
function productLabel_(S, id) {
  var p = byId_(S.produk, 'Product_ID', id);
  return p ? p.Nama_Produk + ' - ' + p.Varian + ' - ' + p.Warna + (p.Ukuran === GROUP_SIZE ? '' : ' - ' + p.Ukuran) : id;
}
var MOVE_TEXT_ = { NORMAL: 'Pindahkan', REPAIR: 'Kirim ke area Repair dari', REWORK: 'Kirim ke area Rework dari', RETURN: 'Kembalikan ke QC 1 dari' };

function getFormOptions(kind) {
  var S = snapshot_();
  return {
    pos: S.po.filter(function (p) { return MES.PO_OPEN.indexOf(p.Status_PO) >= 0; }).map(function (p) {
      return { id: p.PO_ID, batch: p.Batch_ID, product: p.Product_ID, status: p.Status_PO, target: p.Target_Produksi,
               label: productLabel_(S, p.Product_ID) + ' (Batch ' + p.Batch_ID + ', target ' + p.Target_Produksi + ')' };
    }),
    produk: S.produk.filter(function (p) { return p.Status_Aktif === 'Aktif'; }).map(function (p) { return { id: p.Product_ID, nama: p.Nama_Produk, varian: p.Varian, warna: p.Warna, ukuran: p.Ukuran }; }),
    prodProcs: S.proses.filter(function (p) { return p.Jenis_Proses === 'Produksi' && p.Status_Aktif === 'Aktif'; }).sort(function (a, b) { return a.Urutan_Proses - b.Urutan_Proses; }).map(function (p) { return { id: p.Process_ID, name: p.Nama_Proses }; }),
    procs: S.proses.map(function (p) { return { id: p.Process_ID, name: p.Nama_Proses }; }),
    operators: S.operator.filter(function (o) { return o.Status_Aktif === 'Aktif'; }).map(function (o) { return { id: o.Operator_ID, name: o.Nama_Operator + ' (' + procName_(S, o.Process_ID) + ')', proc: o.Process_ID }; }),
    rs: rsLists_()
  };
}

/** Daftar perpindahan yang mungkin (berdasarkan sisa hasil tiap referensi), dengan kalimat biasa. */
function getMovementOptions(poId, S0) {
  var S = S0 || snapshot_(), L = ledger_(S, poId), P = MES.P, out = [], nm = function (id) { return procName_(S, id); };
  var add = function (type, from, to, ref, what, cap) {
    var rem = Number(cap) - (L.used[ref + '|' + type] || 0);
    if (rem > 0) out.push({ type: type, from: from, to: to, ref: ref, qty: rem,
      label: MOVE_TEXT_[type] + (type === 'RETURN' ? ' ' + nm(from) : ' ' + nm(from) + ' \u2192 ' + nm(to)) + ' | ' + what + ' | sisa ' + rem + ' unit' });
  };
  Object.keys(L.idx).forEach(function (id) {
    var e = L.idx[id], r = e.r;
    if (e.k === 'PROD') {
      var src = r.Process_ID, nx = MES.NEXT[src]; if (!nx) return;
      var tag = nm(src) + ' (' + fmtTs_(r.Timestamp) + ')';
      add('NORMAL', src, nx, id, 'hasil OK ' + tag, r.Qty_OK);
      add('REWORK', src, P.REWORK, id, 'hasil Rework ' + tag, r.Qty_Rework);
    } else if (e.k === 'QC') {
      var sp = MES.QC_PROC[r.QC_Stage], tg2 = r.QC_Stage + ' (' + fmtTs_(r.Timestamp) + ')';
      if (r.QC_Stage === 'QC 1') add('NORMAL', sp, P.ASSEMBLY, id, 'yang lolos ' + tg2, r.Qty_Pass);
      add('REWORK', sp, P.REWORK, id, 'hasil Rework ' + tg2, r.Qty_Rework);
    } else if (r.Movement_Type === 'REPAIR' || r.Movement_Type === 'REWORK') {
      add('RETURN', r.To_Process, P.QC1, id, 'unit yang sudah selesai ' + (r.Movement_Type === 'REPAIR' ? 'diperbaiki' : 'di-rework') + ' (' + fmtTs_(r.Timestamp) + ')', r.Qty);
    }
  });
  return out;
}

/** Semua perpindahan yang masih perlu dicatat dari seluruh PO aktif, dalam satu daftar (tanpa memilih PO). */
function getMovementQueue() {
  var S = snapshot_(), out = [], order = { REPAIR: 0, REWORK: 1, RETURN: 2, NORMAL: 3 };
  S.po.filter(function (p) { return MES.PO_OPEN.indexOf(p.Status_PO) >= 0; }).forEach(function (p) {
    getMovementOptions(p.PO_ID, S).forEach(function (o) {
      var parts = o.label.split(' | ');
      out.push({ po: p.PO_ID, batch: p.Batch_ID, product: p.Product_ID, type: o.type, from: o.from, to: o.to, ref: o.ref, qty: o.qty,
        label: parts[0] + ' | ' + productLabel_(S, p.Product_ID) + ' | ' + parts[1] + ' | sisa ' + o.qty + ' unit' });
    });
  });
  out.sort(function (a, b) { return order[a.type] - order[b.type]; });
  return out;
}

/** Daftar hasil yang dapat diperiksa QC. */
function getQcOptions(poId, S0) {
  var S = S0 || snapshot_(), L = ledger_(S, poId), out = [];
  Object.keys(L.idx).forEach(function (id) {
    var e = L.idx[id], r = e.r;
    var add = function (stage, cap, label) { var rem = Number(cap) - (L.chkRef[stage + '|' + id] || 0); if (rem > 0) out.push({ stage: stage, ref: id, qty: rem, label: stage + ' | ' + label + ' | sisa ' + rem + ' unit' }); };
    if (e.k === 'PROD' && r.Process_ID === 'P04') add('QC 1', L.used[id + '|NORMAL'] || 0, 'hasil Topcoat (' + fmtTs_(r.Timestamp) + ')');
    if (e.k === 'PROD' && r.Process_ID === 'P06') add('QC 2', r.Qty_OK, 'hasil Assembly (' + fmtTs_(r.Timestamp) + ')');
    if (e.k === 'MOV' && r.Movement_Type === 'RETURN') add('QC 1', r.Qty, 'unit kembali dari ' + procName_(S, r.From_Process) + ' (' + fmtTs_(r.Timestamp) + ')');
  });
  return out;
}
/** Semua barang yang menunggu QC dari seluruh PO aktif, dalam satu daftar (tanpa memilih PO). */
function getQcQueue() {
  var S = snapshot_(), out = [];
  S.po.filter(function (p) { return MES.PO_OPEN.indexOf(p.Status_PO) >= 0; }).forEach(function (p) {
    getQcOptions(p.PO_ID, S).forEach(function (o) {
      out.push({ po: p.PO_ID, batch: p.Batch_ID, product: p.Product_ID, stage: o.stage, ref: o.ref, qty: o.qty,
        label: o.stage + ' | ' + productLabel_(S, p.Product_ID) + ' | menunggu ' + o.qty + ' unit | ' + o.label.split(' | ')[1] });
    });
  });
  out.sort(function (a, b) { return a.stage === b.stage ? 0 : (a.stage === 'QC 1' ? -1 : 1); });
  return out;
}
function fmtTs_(t) {
  var d = t instanceof Date ? t : new Date(t); if (isNaN(d.getTime())) return '-';
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}

/* ============================ WIP & DASHBOARD ============================ */

/** WIP dihitung oleh formula; fungsi ini memastikan formula tersedia, memicu hitung ulang, dan mengembalikan ringkasan. */
function updateWIPMonitoring() {
  var sh = sheet_(MES.SHEET.WIP); SpreadsheetApp.flush();
  var vals = sh.getDataRange().getValues(), h = vals[0], res = { rows: 0, selisih: [], totalWip: 0 };
  var iA = h.indexOf('PO_ID'), iW = h.indexOf('Total WIP'), iC = h.indexOf('Cek_Saldo');
  for (var i = 1; i < vals.length; i++) {
    if (!vals[i][iA]) continue; res.rows++; res.totalWip += Number(vals[i][iW]) || 0;
    if (vals[i][iC] !== 'OK') res.selisih.push(vals[i][iA]);
  }
  return res;
}

function updateDashboard() {
  var w = updateWIPMonitoring(); SpreadsheetApp.flush();
  var d = sheet_(MES.SHEET.DASH), msg = 'Dashboard diperbarui. Total WIP: ' + w.totalWip + (w.selisih.length ? ' | PERHATIAN selisih saldo pada: ' + w.selisih.join(', ') : ' | saldo konsisten.');
  try { ss_().toast(msg, 'MES', 6); } catch (e) {}
  return { message: msg, wip: w };
}

/* ============================ VALIDASI SELURUH DATA ============================ */

function validateAllData() {
  var S = snapshot_(), issues = [];
  S.po.forEach(function (p) {
    var L = ledger_(S, p.PO_ID);
    L.errors.forEach(function (e) { issues.push('[' + p.PO_ID + '] ' + e); });
    if (L.fg !== L.pass2) issues.push('[' + p.PO_ID + '] Finished Goods (' + L.fg + ') tidak sama dengan total QC 2 Pass (' + L.pass2 + ').');
    if (L.diff !== 0) issues.push('[' + p.PO_ID + '] Selisih saldo: Started - FG - WIP = ' + L.diff + '.');
  });
  [['PROD', 'Transaction_ID'], ['MOV', 'Movement_ID'], ['QC', 'QC_ID'], ['FG', 'FG_ID'], ['SHIP', 'Shipment_ID']].forEach(function (k) {
    var seen = {}, t = readTable_(MES.SHEET[k[0]]);
    t.rows.forEach(function (r) {
      if (seen[r[k[1]]]) issues.push('[' + MES.SHEET[k[0]] + '] ID duplikat: ' + r[k[1]]);
      seen[r[k[1]]] = 1;
      if (r.Status_Data !== MES.ACTIVE && r.Status_Data !== MES.VOID) issues.push('[' + MES.SHEET[k[0]] + '] ' + r[k[1]] + ' tidak berstatus AKTIF/VOID (' + r.Status_Data + '): tidak dihitung.');
    });
  });
  S.qc.filter(act_).forEach(function (q) {
    if (q.QC_Stage === 'QC 2' && Number(q.Qty_Pass) > 0 && !S.fg.some(function (f) { return act_(f) && f.Reference_QC_ID === q.QC_ID; })) issues.push('[FINISHED_GOODS] QC 2 ' + q.QC_ID + ' lolos tetapi belum ada Finished Goods.');
  });
  var msg = issues.length ? issues.length + ' masalah ditemukan:\n- ' + issues.slice(0, 30).join('\n- ') : 'Semua pemeriksaan lolos: saldo konsisten, tidak ada ID ganda, FG sinkron dengan QC 2.';
  try { appendLog_('VALIDASI', 'SEMUA', '-', issues.length + ' masalah', issues.slice(0, 5).join(' | ')); } catch (e) {}
  try { SpreadsheetApp.getUi().alert('Validasi Data', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return { ok: issues.length === 0, issues: issues, message: msg };
}

/* ============================ EDIT HANDLER (trigger terpasang) ============================ */

/**
 * Dipasang lewat installTriggers(). Menjaga integritas:
 *  - sel di baris transaksi yang sudah tercatat otomatis dikembalikan (transaksi lama tidak boleh ditimpa);
 *  - Status_Data tidak boleh diisi manual;
 *  - ID otomatis untuk PO, produk, operator, downtime.
 */
function onEditHandler(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet(), name = sh.getName(), r = e.range.getRow();
  if (r < 2) return;
  var protectedSheets = [MES.SHEET.PROD, MES.SHEET.MOV, MES.SHEET.QC, MES.SHEET.FG, MES.SHEET.SHIP];
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (protectedSheets.indexOf(name) >= 0) {
    var stIdx = headers.indexOf('Status_Data'), c = e.range.getColumn();
    if (c > stIdx + 1) return;                        // kolom formula/otomatis
    if (e.range.getNumRows() > 1 || e.range.getNumColumns() > 1) { try { ss_().toast('Edit banyak sel pada sheet transaksi tidak dapat dipulihkan otomatis. Gunakan menu MES Management.', 'MES', 8); } catch (x) {} return; }
    var recorded = sh.getRange(r, stIdx + 1).getValue();
    if (c === stIdx + 1) {                            // Status_Data hanya boleh diubah script
      e.range.setValue(restoreVal_(e.oldValue));
      appendLog_('EDIT_DITOLAK', name, String(sh.getRange(r, 1).getValue()), 'Status_Data tidak boleh diubah manual', 'nilai dicoba: ' + e.value);
      return;
    }
    if (recorded === MES.ACTIVE || recorded === MES.VOID) {
      e.range.setValue(restoreVal_(e.oldValue));
      appendLog_('EDIT_DITOLAK', name, String(sh.getRange(r, 1).getValue()), 'Transaksi lama tidak boleh ditimpa; gunakan pembatalan + transaksi pengganti', headers[c - 1] + ': ' + e.oldValue + ' -> ' + e.value);
      try { ss_().toast('Transaksi lama tidak boleh diubah. Batalkan lalu input pengganti.', 'MES', 8); } catch (x) {}
    } else {
      try { ss_().toast('Baris ini belum tercatat. Gunakan menu MES Management > Input ... agar tervalidasi dan dihitung.', 'MES', 8); } catch (x) {}
    }
    return;
  }
  var auto = {}; auto[MES.SHEET.PO] = ['PO_ID', 'PO-' + Utilities.formatDate(MES.now(), 'Asia/Jakarta', 'yyMM') + '-'];
  auto[MES.SHEET.PRODUK] = ['Product_ID', 'PRD-']; auto[MES.SHEET.OPERATOR] = ['Operator_ID', 'OP-']; auto[MES.SHEET.DT] = ['Downtime_ID', 'DT-'];
  if (auto[name]) {
    var key = auto[name][0], ki = headers.indexOf(key); if (e.range.getColumn() === ki + 1) return;
    if (sh.getRange(r, ki + 1).getValue() !== '') return;
    var vals = sh.getRange(2, ki + 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues(), max = 0;
    vals.forEach(function (v) { var m = String(v[0]).match(/(\d+)$/); if (m) max = Math.max(max, parseInt(m[1], 10)); });
    var pad = name === MES.SHEET.DT ? 6 : 3;
    sh.getRange(r, ki + 1).setValue(auto[name][1] + ('000000' + (max + 1)).slice(-pad));
    if (name === MES.SHEET.PO) {
      var ti = headers.indexOf('Tanggal_PO'); if (ti >= 0 && sh.getRange(r, ti + 1).getValue() === '') sh.getRange(r, ti + 1).setValue(autoTimestamp());
      var si = headers.indexOf('Status_PO'); if (si >= 0 && sh.getRange(r, si + 1).getValue() === '') sh.getRange(r, si + 1).setValue('Draft');
    }
  }
}

/** e.oldValue selalu string; kembalikan angka bila memang angka agar format sel tidak berubah. */
function restoreVal_(v) {
  if (v === undefined || v === null) return '';
  return (v !== '' && !isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(String(v))) ? Number(v) : v;
}

/* ============================ ADMINISTRASI ============================ */

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onEditHandler') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onEditHandler').forSpreadsheet(ss_()).onEdit().create();
  SpreadsheetApp.getUi().alert('Trigger onEdit terpasang. Pengeditan transaksi lama kini dikembalikan otomatis dan dicatat di LOG_AUDIT.');
}

function applyProtections() {
  var ss = ss_(), me = Session.getEffectiveUser();
  var full = ['MASTER_PROSES', 'WIP_MONITORING', 'KALKULASI', 'DASHBOARD', 'LAPORAN', 'DOKUMENTASI'];
  full.forEach(function (n) {
    var sh = ss.getSheetByName(n); if (!sh) return;
    var p = sh.protect().setDescription('MES: sheet formula/master - hanya admin'); p.addEditor(me);
    if (n === 'DASHBOARD') { p.setUnprotectedRanges([sh.getRange('C5'), sh.getRange('E5'), sh.getRange('G5'), sh.getRange('I5'), sh.getRange('K5'), sh.getRange('M5')]); }
    if (p.canDomainEdit && p.canDomainEdit()) p.setDomainEdit(false);
  });
  [MES.SHEET.PROD, MES.SHEET.MOV, MES.SHEET.QC, MES.SHEET.FG, MES.SHEET.SHIP, MES.SHEET.LOG].forEach(function (n) {
    var sh = ss.getSheetByName(n); if (!sh) return;
    var p = sh.protect().setDescription('MES: transaksi hanya lewat menu/script'); p.setWarningOnly(true);
  });
  SpreadsheetApp.getUi().alert('Proteksi diterapkan: sheet master/formula (admin saja) dan sheet transaksi (peringatan saat diedit manual).');
}

/** Go-live: hapus baris bertanda [DEMO] dari PO, transaksi, FG, downtime. Dicatat di LOG_AUDIT. */
function resetDemoData() {
  var ui = SpreadsheetApp.getUi();
  var a = ui.alert('Reset Data DEMO', 'Semua baris dengan Keterangan diawali "[DEMO]" pada PRODUCTION_ORDER, transaksi, FINISHED_GOODS, dan DOWNTIME akan dihapus PERMANEN.\nLakukan hanya sekali, sebelum produksi nyata. Lanjutkan?', ui.ButtonSet.YES_NO);
  if (a !== ui.Button.YES) return;
  var targets = [['PO', 'Keterangan'], ['PROD', 'Keterangan'], ['MOV', 'Keterangan'], ['QC', 'Keterangan'], ['FG', 'Keterangan'], ['SHIP', 'Keterangan'], ['DT', 'Keterangan']];
  var removed = [];
  withLock_(function () {
    targets.forEach(function (t) {
      var sh = sheet_(MES.SHEET[t[0]]), vals = sh.getDataRange().getValues(), h = vals[0].map(String);
      var lastIdx = t[0] === 'PO' ? h.indexOf('Keterangan') : (t[0] === 'DT' ? h.indexOf('Keterangan') : h.indexOf('Status_Data'));
      var kc = h.indexOf(t[1]), keep = [], n = 0;
      for (var i = 1; i < vals.length; i++) {
        if (vals[i][0] === '') continue;
        if (String(vals[i][kc]).indexOf('[DEMO]') === 0) n++; else keep.push(vals[i].slice(0, lastIdx + 1));
      }
      var width = lastIdx + 1, total = Math.max(vals.length - 1, 1);
      sh.getRange(2, 1, total, width).clearContent();
      if (keep.length) sh.getRange(2, 1, keep.length, width).setValues(keep);
      removed.push(MES.SHEET[t[0]] + ': ' + n);
    });
    appendLog_('RESET_DEMO', 'SEMUA', '-', 'Go-live: hapus data DEMO', removed.join('; '));
  });
  ui.alert('Selesai', 'Baris DEMO dihapus - ' + removed.join(', '), ui.ButtonSet.OK);
}


/* ============================ RESET SEMUA DATA (KECUALI MASTER) ============================ */

/** Sheet yang dikosongkan: kunci MES.SHEET -> kolom input terakhir (kolom setelahnya adalah formula dan tidak disentuh). */
var RESET_TARGETS = [['PO', 'Keterangan'], ['PROD', 'Status_Data'], ['MOV', 'Status_Data'], ['QC', 'Status_Data'], ['FG', 'Status_Data'],
  ['SHIP', 'Status_Data'], ['POOL', 'Status_Data'], ['DT', 'Keterangan'], ['RS', 'Status_Data'], ['RSH', 'Status_Data']];

/** Hitung baris yang akan dihapus per sheet (tanpa mengubah apa pun). */
function resetPreview_() {
  var ss = ss_(), out = [];
  RESET_TARGETS.forEach(function (t) {
    var sh = ss.getSheetByName(MES.SHEET[t[0]]); if (!sh) return;
    var n = 0, vals = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
    for (var i = 1; i < vals.length; i++) if (vals[i][0] !== '') n++;
    out.push({ sheet: MES.SHEET[t[0]], rows: n });
  });
  return out;
}

/**
 * Inti reset (tanpa dialog, agar bisa diuji). Mengosongkan isi kolom input (dan kolom Prioritas pada PO) di sheet transaksi.
 * TIDAK menyentuh: MASTER_*, PENGATURAN_JADWAL, rumus, validasi, format, dan LOG_AUDIT (riwayat dipertahankan, ditambah satu catatan reset).
 * ID berikutnya mulai lagi dari nomor 1 karena ID dihitung dari isi sheet.
 */
function resetAllData_() {
  var removed = [];
  withLock_(function () {
    RESET_TARGETS.forEach(function (t) {
      var sh = ss_().getSheetByName(MES.SHEET[t[0]]); if (!sh) return;
      var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
      var last = h.indexOf(t[1]); if (last < 0) throw new Error('Kolom ' + t[1] + ' tidak ada di ' + sh.getName() + '; reset dibatalkan.');
      var rows = Math.max(sh.getMaxRows() - 1, 1), n = 0;
      var ids = sh.getRange(2, 1, rows, 1).getValues();
      for (var i = 0; i < ids.length; i++) if (ids[i][0] !== '') n++;
      sh.getRange(2, 1, rows, last + 1).clearContent();
      if (t[0] === 'PO') { var pc = h.indexOf('Prioritas (opsional)'); if (pc >= 0) sh.getRange(2, pc + 1, rows, 1).clearContent(); }
      removed.push(sh.getName() + ': ' + n);
    });
    appendLog_('RESET_SEMUA', 'SEMUA', '-', 'Reset data kecuali master', removed.join('; '));
  });
  return removed;
}

/** Menu: dua langkah konfirmasi (ringkasan jumlah baris, lalu ketik RESET). */
function resetSemuaData() {
  var ui = SpreadsheetApp.getUi(), pv = resetPreview_();
  var total = pv.reduce(function (a, p) { return a + p.rows; }, 0);
  var ringkas = pv.map(function (p) { return '- ' + p.sheet + ': ' + p.rows + ' baris'; }).join('\n');
  var a = ui.alert('Reset Semua Data (kecuali master)',
    'Akan dihapus PERMANEN (' + total + ' baris):\n' + ringkas +
    '\n\nTidak dihapus: MASTER_PRODUK, MASTER_PROSES, MASTER_OPERATOR, MASTER_WARNA, PENGATURAN_JADWAL, rumus, dan LOG_AUDIT.' +
    '\n\nSaran: buat salinan dulu lewat File > Buat salinan. Lanjutkan?', ui.ButtonSet.YES_NO);
  if (a !== ui.Button.YES) return;
  var r = ui.prompt('Konfirmasi akhir', 'Ketik RESET (huruf besar) untuk melanjutkan.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || String(r.getResponseText()).trim() !== 'RESET') { ui.alert('Dibatalkan', 'Tidak ada data yang dihapus.', ui.ButtonSet.OK); return; }
  var removed = resetAllData_();
  try { updateDashboard(); } catch (e) { /* dashboard dihitung ulang otomatis oleh rumus */ }
  ui.alert('Reset selesai', 'Data dihapus - ' + removed.join(', ') + '\nData master tidak berubah.', ui.ButtonSet.OK);
}