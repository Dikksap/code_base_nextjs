import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";
import { QcPageView } from "@/features/mes/qc-page";
import { StagePage } from "@/features/mes/stage-page";

export const metadata = { title: "Input Produksi — Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiInputPage({ params }: DivisionParams) {
  return (
    <DivisionRoute
      params={params}
      render={(d) => (d.slug === "qc" ? <QcPageView history={false} /> : <StagePage proc={d.pids[0]!} />)}
    />
  );
}
