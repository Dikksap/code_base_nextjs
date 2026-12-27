import Link from "next/link";
import { ArrowRight, Factory } from "lucide-react";
import { PageHeader, pageContainerClass } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { DIVISIONS } from "@/features/divisi/divisions";

export const metadata = { title: "Pilih Divisi" };

export default function DivisiPage() {
  return (
    <main className={pageContainerClass}>
      <PageHeader icon={Factory} title="Pilih Divisi" description="Buka halaman kerja divisi Anda." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {DIVISIONS.map((d) => (
          <Link key={d.slug} href={`/divisi/${d.slug}`} className="rounded-xl">
            <Card className="flex min-h-24 items-center justify-between gap-2 p-4 text-base font-semibold hover:bg-accent">
              {d.label}
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}
