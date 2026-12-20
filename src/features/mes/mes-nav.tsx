"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/mes", label: "Dashboard" },
  { href: "/mes/produksi", label: "Produksi" },
  { href: "/mes/perpindahan", label: "Perpindahan" },
  { href: "/mes/qc", label: "QC" },
  { href: "/mes/pengiriman", label: "Pengiriman" },
  { href: "/mes/rework", label: "Rework & Scrap" },
  { href: "/mes/stok-bersama", label: "Stok Bersama" },
];

export function MesNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const links = isAdmin ? [...LINKS, { href: "/mes/master", label: "Master" }] : LINKS;
  return (
    <nav className="flex flex-wrap gap-1" aria-label="Navigasi MES">
      {links.map((l) => {
        const active =
          l.href === "/mes" ? pathname === "/mes" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              active
                ? "bg-foreground text-background"
                : "hover:bg-accent"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
