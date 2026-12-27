import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";
import { StagePage } from "@/features/mes/stage-page";

export const metadata = { title: "Input Produksi — Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiInputPage({ params }: DivisionParams) {
  return <DivisionRoute params={params} part="input" render={(d) => <StagePage proc={d.pids[0]!} part="input" />} />;
}
