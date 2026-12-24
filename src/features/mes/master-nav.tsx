"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  ListPlus,
  Package,
  Palette,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/mes/master/po", label: "Production Order", icon: ClipboardList },
  { href: "/mes/master/produk", label: "Produk", icon: Package },
  { href: "/mes/master/operator", label: "Operator", icon: UserRound },
  { href: "/mes/master/warna", label: "Pemetaan Warna", icon: Palette },
  { href: "/mes/master/alasan", label: "Alasan & Penanganan", icon: ListPlus },
  { href: "/mes/master/reset", label: "Reset Data", icon: Trash2 },
];

export function MasterNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigasi master data"
      className="flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg border bg-card p-1"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className="size-3.5 shrink-0" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
