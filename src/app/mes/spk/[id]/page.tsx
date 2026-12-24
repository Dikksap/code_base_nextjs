import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageContainerClass } from "@/components/page-header";
import { PageLoading } from "@/components/page-loading";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/features/spk/print-button";
import { SpkSheet } from "@/features/spk/spk-sheet";
import { db } from "@/lib/db";

export const metadata = { title: "Cetak SPK — MES" };

export default function SpkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SpkDetail params={params} />
    </Suspense>
  );
}

async function SpkDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const spk = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await db.spk.findUnique({ where: { id } }) : null;
  if (!spk) notFound();
  return (
    <main className={`${pageContainerClass} print:max-w-none print:p-0`}>
      <div className="flex justify-between gap-2 print:hidden">
        <Button asChild variant="outline"><Link href="/mes/spk">Daftar SPK</Link></Button>
        <PrintButton />
      </div>
      <SpkSheet spk={{ ...spk, date: spk.date.toISOString().slice(0, 10) }} />
    </main>
  );
}
