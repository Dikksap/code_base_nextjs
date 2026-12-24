import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageLoading } from "@/components/page-loading";
import { ReasonForm } from "@/features/mes/master-forms";
import { reasonsByKind } from "@/features/mes/queries";

export const metadata = { title: "Alasan & Penanganan — Master MES" };

const KIND_LABEL: Record<string, string> = {
  REWORK_REASON: "Alasan rework",
  REWORK_HANDLING: "Penanganan rework",
  SCRAP_REASON: "Alasan scrap",
  SCRAP_HANDLING: "Penanganan scrap",
};

export default function MasterAlasanPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MasterAlasanContent />
    </Suspense>
  );
}

async function MasterAlasanContent() {
  const reasons = await reasonsByKind();

  return (
    <section className="space-y-3">
      <ReasonForm />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Object.entries(reasons).map(([kind, labels]) => (
          <Card key={kind} className="p-4">
            <h3 className="text-sm font-semibold">{KIND_LABEL[kind] ?? kind}</h3>
            {labels.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Belum ada pilihan.</p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {labels.map((l) => (
                  <li key={l}>
                    <Badge variant="secondary" className="font-normal">{l}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}
