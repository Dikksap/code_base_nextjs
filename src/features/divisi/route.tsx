import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { DIVISIONS, findDivision, hasTab, type Division, type TabPart } from "./divisions";

export type DivisionParams = { params: Promise<{ divisi: string }> };

export const divisionStaticParams = () => DIVISIONS.map((d) => ({ divisi: d.slug }));

type Props = DivisionParams & { part?: TabPart; render: (d: Division) => React.ReactNode };

async function Resolve({ params, part = "beranda", render }: Props) {
  const division = findDivision((await params).divisi);
  if (!division || !hasTab(division.slug, part)) notFound();
  // generateStaticParams membuat isi ikut diprerender; data dan jam harus dibaca saat ada permintaan.
  await io();
  return render(division);
}

/** Baca divisi dari alamat di dalam <Suspense>; divisi atau tab yang tidak ada menjadi 404. */
export function DivisionRoute(props: Props) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Resolve {...props} />
    </Suspense>
  );
}
