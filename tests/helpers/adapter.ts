import type { Snapshot } from '../../src/domain/types';

/* Mengubah snapshot gaya sheet (kunci snake) dari Code.gs menjadi Snapshot camelCase untuk uji paritas. */
const d = (v: unknown) => (v instanceof Date ? v : new Date(String(v)));
type R = Record<string, any>;

export function toSnapshot(g: Record<string, R[]>, extra?: Partial<Snapshot>): Snapshot {
  return {
    products: g.produk.map((r) => ({ id: r.Product_ID, name: r.Nama_Produk, variant: r.Varian, color: r.Warna, size: r.Ukuran, active: r.Status_Aktif === 'Aktif' })),
    processes: g.proses.map((r) => ({ id: r.Process_ID, name: r.Nama_Proses, kind: r.Jenis_Proses, active: r.Status_Aktif === 'Aktif' })),
    operators: g.operator.map((r) => ({ id: r.Operator_ID, name: r.Nama_Operator, processId: r.Process_ID, active: r.Status_Aktif === 'Aktif' })),
    pos: g.po.map((r) => ({ id: r.PO_ID, batchId: r.Batch_ID, productId: r.Product_ID, target: Number(r.Target_Produksi), status: r.Status_PO })),
    prod: g.prod.map((r) => ({ id: r.Transaction_ID, timestamp: d(r.Timestamp), poId: r.PO_ID, batchId: r.Batch_ID, productId: r.Product_ID, processId: r.Process_ID, operatorId: r.Operator_ID, qtyInput: r.Qty_Input, qtyOk: r.Qty_OK, qtyRework: r.Qty_Rework, qtyScrap: r.Qty_Reject, note: r.Keterangan, status: r.Status_Data })),
    mov: g.mov.map((r) => ({ id: r.Movement_ID, timestamp: d(r.Timestamp), poId: r.PO_ID, batchId: r.Batch_ID, productId: r.Product_ID, fromProcess: r.From_Process, toProcess: r.To_Process, type: r.Movement_Type, qty: r.Qty, refId: r.Reference_Transaction_ID, operatorId: r.Operator_ID, note: r.Keterangan, status: r.Status_Data })),
    qc: g.qc.map((r) => ({ id: r.QC_ID, timestamp: d(r.Timestamp), poId: r.PO_ID, batchId: r.Batch_ID, productId: r.Product_ID, stage: r.QC_Stage, refId: r.Reference_Transaction_ID, qtyCheck: r.Qty_Check, qtyPass: r.Qty_Pass, qtyRework: r.Qty_Rework, qtyScrap: r.Qty_Reject, operatorId: r.Operator_ID, note: r.Keterangan, status: r.Status_Data })),
    fg: g.fg.map((r) => ({ id: r.FG_ID, timestamp: d(r.Timestamp), poId: r.PO_ID, batchId: r.Batch_ID, productId: r.Product_ID, qtyFg: r.Qty_FG, refQcId: r.Reference_QC_ID, label: r.Produk, note: r.Keterangan, status: r.Status_Data })),
    ship: g.ship.map((r) => ({ id: r.Shipment_ID, timestamp: d(r.Timestamp), fgId: r.FG_ID, poId: r.PO_ID, productId: r.Product_ID, qty: r.Qty_Kirim, destination: r.Tujuan, docRef: r.Dokumen_Ref, note: r.Keterangan, status: r.Status_Data })),
    rs: [], rsh: [], pool: [], rws: [], checks: [],
    ...extra,
  };
}

/** Peta input DTO gaya sheet -> DTO camelCase. */
export const mapProd = (x: R) => ({ poId: x.PO_ID, batchId: x.Batch_ID, productId: x.Product_ID, processId: x.Process_ID, operatorId: x.Operator_ID, qtyInput: x.Qty_Input, qtyOk: x.Qty_OK, qtyRework: x.Qty_Rework, qtyScrap: x.Qty_Reject, note: x.Keterangan, reworkReason: x.AlasanRework, reworkHandling: x.PenangananRework, scrapReason: x.AlasanScrap, scrapHandling: x.PenangananScrap });
export const mapMov = (x: R) => ({ poId: x.PO_ID, batchId: x.Batch_ID, productId: x.Product_ID, fromProcess: x.From_Process, toProcess: x.To_Process, type: x.Movement_Type, qty: x.Qty, refId: x.Reference_Transaction_ID, operatorId: x.Operator_ID, note: x.Keterangan });
export const mapQc = (x: R) => ({ poId: x.PO_ID, batchId: x.Batch_ID, productId: x.Product_ID, stage: x.QC_Stage, refId: x.Reference_Transaction_ID, qtyCheck: x.Qty_Check, qtyPass: x.Qty_Pass, qtyRework: x.Qty_Rework, qtyScrap: x.Qty_Reject, operatorId: x.Operator_ID, note: x.Keterangan, reworkReason: x.AlasanRework, reworkHandling: x.PenangananRework, scrapReason: x.AlasanScrap, scrapHandling: x.PenangananScrap });
