import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";
import { QcPageView } from "@/features/mes/qc-page";
import { StagePage } from "@/features/mes/stage-page";

export const metadata = { title: "Rework — Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiReworkPage({ params }: DivisionParams) {
  return <DivisionRoute params={params} part="rework" render={(d) => d.slug === "qc" ? <QcPageView part="rework" /> : <StagePage proc={d.pids[0]!} part="rework" />} />;
}
