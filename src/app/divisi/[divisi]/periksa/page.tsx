import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";
import { QcPageView } from "@/features/mes/qc-page";
import { StagePage } from "@/features/mes/stage-page";

export const metadata = { title: "Periksa — Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiPeriksaPage({ params }: DivisionParams) {
  return <DivisionRoute params={params} part="periksa" render={(d) => d.slug === "qc" ? <QcPageView part="periksa" /> : <StagePage proc={d.pids[0]!} part="periksa" />} />;
}
