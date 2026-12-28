/** Konfigurasi alur proses (sama dengan MES di Code.gs). */
export const P = {
  BUFFING: 'P01', BASECOAT: 'P02', DECAL: 'P03', TOPCOAT: 'P04', QC1: 'P05',
  ASSEMBLY: 'P06', QC2: 'P07', FG: 'P08', REWORK: 'P10',
} as const;

/** Alur NORMAL: tahap -> tahap berikutnya. */
export const NEXT: Record<string, string> = { P01: 'P02', P02: 'P03', P03: 'P04', P04: 'P05', P05: 'P06', P06: 'P07' };
export const QC_PROC: Record<string, string> = { 'QC 1': 'P05', 'QC 2': 'P07' };
/** Proses produksi yang diperiksa tiap QC. */
export const QC_SOURCE_PROC: Record<string, string> = { 'QC 1': 'P04', 'QC 2': 'P06' };
export const PO_OPEN = ['Released', 'In Progress'] as const;
export const DUP_WINDOW_MIN = 10;
export const GROUP_SIZE = 'Semua ukuran';
export const ID_PREFIX = { prod: 'TRX', mov: 'MOV', qc: 'QC', fg: 'FG', ship: 'SHP', rs: 'RS', rsh: 'PNG', log: 'LOG', pool: 'STK', dt: 'DT', rws: 'RWS', check: 'PRK' } as const;
/** Pilihan bawaan alasan/penanganan (dapat diubah admin di tabel ReasonOption). */
export const RS_DEFAULT = {
  REWORK_REASON: ['Permukaan kasar / perlu amplas ulang', 'Cat tidak rata', 'Cat bergelembung / kawah', 'Debu atau kotoran menempel', 'Decal bergeser / bergelembung', 'Warna tidak sesuai', 'Goresan ringan', 'Perakitan kurang rapat / salah pasang', 'Lainnya (isi di Keterangan)'],
  REWORK_HANDLING: ['Amplas ulang', 'Cat ulang', 'Poles', 'Ganti decal', 'Rakit ulang / ganti komponen', 'Bersihkan', 'Lainnya (isi di Keterangan)'],
  SCRAP_REASON: ['Retak / pecah', 'Cacat bodi tidak dapat diperbaiki', 'Cat rusak berat', 'Decal rusak tidak bisa diganti', 'Warna salah tidak bisa diperbaiki', 'Terjatuh / rusak saat penanganan', 'Lainnya (isi di Keterangan)'],
  SCRAP_HANDLING: ['Dibuang ke limbah', 'Dijual sebagai afkir', 'Didaur ulang', 'Dikembalikan ke supplier', 'Lainnya (isi di Keterangan)'],
} as const;
