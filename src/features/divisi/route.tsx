import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { DIVISIONS, findDivision, type Division } from "./divisions";

export type DivisionParams = { params: Promise<{ divisi: string }> };

export const divisionStaticParams = () => DIVISIONS.map((d) => ({ divisi: d.slug }));

async function Resolve({ params, render }: DivisionParams & { render: (d: Division) => React.ReactNode }) {
  const division = findDivision((await params).divisi);
  if (!division) notFound();
  return render(division);
}

/** Baca divisi dari alamat di dalam <Suspense>; alamat yang tidak dikenal menjadi 404. */
export function DivisionRoute(props: DivisionParams & { render: (d: Division) => React.ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Resolve {...props} />
    </Suspense>
  );
}
