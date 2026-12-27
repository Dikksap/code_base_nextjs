"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChartColumn, ClipboardCheck, House, RotateCcw, SquarePen } from "lucide-react";
import { cn } from "@/lib/utils";
import { divisionTabs, findDivision } from "./divisions";

const ICONS = { beranda: House, periksa: ClipboardCheck, input: SquarePen, rework: RotateCcw, hasil: ChartColumn };

const useDivision = () => findDivision(usePathname().split("/")[2] ?? "");

/** Kiri kepala halaman: kembali ke pilihan divisi dan nama divisi yang sedang dibuka. */
export function DivisionTitle() {
  const division = useDivision();
  if (!division) return <span className="text-sm font-semibold">Halaman Divisi</span>;
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Link href="/divisi" aria-label="Ganti divisi" className="flex size-10 shrink-0 items-center justify-center rounded-md hover:bg-accent">
        <ArrowLeft className="size-5" />
      </Link>
      <span className="truncate text-base font-semibold">{division.label}</span>
    </div>
  );
}

/** Tab di bawah layar, dalam jangkauan ibu jari. */
export function DivisionTabs() {
  const pathname = usePathname();
  const division = useDivision();
  if (!division) return null;
  const tabs = divisionTabs(division.slug);
  return (
    <nav aria-label="Menu divisi" className="app-bar fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] print:hidden">
      <ul className="mx-auto flex max-w-3xl">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          const Icon = ICONS[tab.part];
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs font-medium",
                  active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-5" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
