import { DivisionHasil } from "@/features/divisi/hasil";
import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";

export const metadata = { title: "Hasil Produksi — Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiHasilPage({ params }: DivisionParams) {
  return <DivisionRoute params={params} render={(d) => <DivisionHasil division={d} />} />;
}
