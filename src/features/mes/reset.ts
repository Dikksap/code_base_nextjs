import type { Prisma } from "@/generated/prisma/client";

/**
 * Sama dengan "Reset Semua Data (kecuali master)" di Sheets: hanya tabel transaksi yang dikosongkan.
 * Data harian ikut dihapus (berbeda dari Sheets). Master, pengaturan jadwal/kapasitas, catatan selisih, template SPK/label, akun, dan log audit dipertahankan.
 * Urutan penting (foreign key): anak dihapus sebelum induk.
 */
export const RESET_TABLES = [
  ["spk", "Surat Perintah Kerja"],
  ["handlingHistory", "Riwayat penanganan"],
  ["reworkStep", "Langkah rework"],
  ["reworkScrapLog", "Log rework & scrap"],
  ["shipment", "Pengiriman"],
  ["labelPrint", "Cetak label FG"],
  ["fgScanLog", "Log scan barcode FG"],
  ["fgBarcodeCounter", "Nomor urut barcode FG"],
  ["finishedGood", "Finished Goods"],
  ["qcEntry", "QC"],
  ["movement", "Perpindahan"],
  ["productionEntry", "Produksi"],
  ["poolCheck", "Pemeriksaan serah terima"],
  ["sharedStock", "Stok bersama"],
  ["downtime", "Downtime"],
  ["dailyCapacityLog", "Data harian per divisi"],
  ["productionOrder", "Production Order"],
] as const;

export async function resetPreview(tx: Prisma.TransactionClient) {
  return Promise.all(
    RESET_TABLES.map(async ([table, label]) => ({ label, rows: await (tx[table] as { count(): Promise<number> }).count() })),
  );
}

export async function resetTransactionData(tx: Prisma.TransactionClient, actor: string) {
  const removed: string[] = [];
  for (const [table, label] of RESET_TABLES) {
    const { count } = await (tx[table] as { deleteMany(): Promise<{ count: number }> }).deleteMany();
    removed.push(`${label}: ${count}`);
  }
  await tx.auditLog.create({
    data: { actor, action: "RESET_SEMUA", record: "SEMUA", reason: "Reset data kecuali master", detail: removed.join("; ") },
  });
  return removed;
}
