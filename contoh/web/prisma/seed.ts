import { PrismaClient } from '@prisma/client';
import { RS_DEFAULT } from '../src/domain/config';

const prisma = new PrismaClient();

async function main() {
  const proses = [
    ['P01', 'Buffing', 'Produksi'], ['P02', 'Basecoat', 'Produksi'], ['P03', 'Decal', 'Produksi'],
    ['P04', 'Topcoat', 'Produksi'], ['P05', 'QC 1', 'QC'], ['P06', 'Assembly', 'Produksi'],
    ['P07', 'QC 2', 'QC'], ['P08', 'Finished Goods', 'Gudang'], ['P10', 'Rework', 'Produksi'],
  ];
  for (const [id, name, kind] of proses) {
    await prisma.process.upsert({ where: { id }, update: { name, kind }, create: { id, name, kind } });
  }
  for (const [kind, labels] of Object.entries(RS_DEFAULT)) {
    for (const label of labels) {
      await prisma.reasonOption.upsert({
        where: { kind_label: { kind: kind as never, label } }, update: {}, create: { kind: kind as never, label },
      });
    }
  }
  console.log('Seed selesai: proses dan daftar alasan/penanganan.');
}
main().finally(() => prisma.$disconnect());
