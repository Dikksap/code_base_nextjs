export type Status = 'AKTIF' | 'VOID';
export type PoStatus = 'Draft' | 'Released' | 'In Progress' | 'Completed' | 'Cancelled';
/** Repair sudah dihapus dari alur: hanya Rework (dikerjakan ulang) dan Scrap (dibuang). */
export type MovementType = 'NORMAL' | 'REWORK' | 'RETURN';
export type QcStage = 'QC 1' | 'QC 2';
export type Num = number | string | null | undefined;

export interface Product { id: string; name: string; variant: string; color: string; size: string; active: boolean }
export interface ProcessDef { id: string; name: string; kind: string; active: boolean }
export interface Operator { id: string; name?: string; processId: string; active: boolean }
export interface ProductionOrder { id: string; batchId: string; productId: string; target: number; status: PoStatus }

interface Base { id: string; timestamp: Date; status: Status }
export interface ProdRow extends Base { poId: string; batchId: string; productId: string; processId: string; operatorId: string; qtyInput: number; qtyOk: number; qtyRework: number; qtyScrap: number; note: string; cardStepId?: string }
export interface MovRow extends Base { poId: string; batchId: string; productId: string; fromProcess: string; toProcess: string; type: MovementType; qty: number; refId: string; operatorId: string; note: string }
export interface QcRow extends Base { poId: string; batchId: string; productId: string; stage: QcStage; refId: string; qtyCheck: number; qtyPass: number; qtyRework: number; qtyScrap: number; operatorId: string; note: string; cardStepId?: string }
export interface FgRow extends Base { poId: string; batchId: string; productId: string; qtyFg: number; refQcId: string; label: string; note: string }
export interface ShipRow extends Base { fgId: string; poId: string; productId: string; qty: number; destination: string; docRef: string; note: string }

/** Satu baris catatan rework/scrap beserta alasan dan cara penanganannya. */
export interface RsRow extends Base { kind: 'Rework' | 'Scrap'; stage: string; poId: string; batchId: string; productId: string; productLabel: string; refId: string; qty: number; reason: string; handling: string; note: string; operatorId: string; causeProc?: string; targetProc?: string }
/** Riwayat penanganan (progres sampai selesai). */
export interface RshRow extends Base { rsId: string; qtyDone: number; result: string; note: string; operatorId: string; refMovementId: string }
/** Satu kali pengerjaan kartu rework di satu divisi. */
export interface ReworkStepRow extends Base { cardId: string; proc: string; round: number; operatorId: string; productId: string; qtyOk: number; qtyRework: number; qtyScrap: number; qtySendBack: number; targetProc: string; causeProc: string; reason: string; handling: string; note: string }

/** Stok bersama (Buffing/Basecoat/Decal belum atas nama PO; PO terikat di Topcoat). */
export interface PoolRow extends Base { stage: 'Buffing' | 'Basecoat' | 'Decal' | 'Topcoat'; key: string; baseCoat: string; qtyInput: number; qtyOk: number; qtyScrap: number; operatorId: string; note: string; needsCheck?: boolean }

/** Divisi yang hasilnya masuk stok bersama dan diperiksa penerimanya. */
export type PoolStage = 'Buffing' | 'Basecoat' | 'Decal';
/** Pemeriksaan terima atas hasil stok bersama; `stage` = divisi pembuat. */
export interface PoolCheckRow extends Base { stage: PoolStage; key: string; baseCoat: string; qtyPass: number; qtyRework: number; qtyScrap: number; operatorId: string; note: string }

export interface Snapshot {
  products: Product[]; processes: ProcessDef[]; operators: Operator[]; pos: ProductionOrder[];
  prod: ProdRow[]; mov: MovRow[]; qc: QcRow[]; fg: FgRow[]; ship: ShipRow[]; rs: RsRow[]; rsh: RshRow[]; pool: PoolRow[]; rws: ReworkStepRow[]; checks: PoolCheckRow[];
}

/** Satu alasan beserta jumlah unitnya; dipakai bila rework/scrap terdiri dari beberapa alasan. */
export interface ReasonLine { reason: string; handling: string; qty: number; causeProc?: string; targetProc?: string }
export interface ReasonInput { reworkReason?: string; reworkHandling?: string; scrapReason?: string; scrapHandling?: string; reworkCause?: string; reworkTarget?: string; reworkLines?: ReasonLine[]; scrapLines?: ReasonLine[] }
export interface Ctx { now: Date }
export interface Check { ok: boolean; errors: string[] }

export interface Ledger {
  errors: string[]; bal: Record<string, number>; started: number; fg: number; shipped: number; pass2: number; wip: number;
  scrap: number; scrapBy: Record<string, number>; diff: number;
  used: Record<string, number>; capOf: Record<string, number>; chkRef: Record<string, number>;
  idx: Record<string, { k: 'PROD' | 'QC' | 'MOV'; r: ProdRow | QcRow | MovRow }>; recv: Record<string, number>;
}
