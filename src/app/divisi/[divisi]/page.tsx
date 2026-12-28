import { DivisionBeranda } from "@/features/divisi/beranda";
import { DivisionRoute, divisionStaticParams, type DivisionParams } from "@/features/divisi/route";

export const metadata = { title: "Beranda Divisi" };
export const generateStaticParams = divisionStaticParams;

export default function DivisiBerandaPage({ params }: DivisionParams) {
  return <DivisionRoute params={params} render={(d) => <DivisionBeranda division={d} />} />;
}
