"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowLeftRight,
  Boxes,
  CalendarCog,
  CalendarRange,
  ChartColumnBig,
  ClipboardList,
  Disc3,
  PaintBucket,
  SprayCan,
  Sticker,
  Wrench,
  FileBarChart,
  Gauge,
  History,
  Layers,
  NotebookPen,
  SearchCheck,
  TimerOff,
  TrendingUp,
  Factory,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Printer,
  ScanBarcode,
  ScrollText,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Truck,
  type LucideIcon,
  MapPinned,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

const GROUPS: { label: string; adminOnly?: boolean; items: NavItem[] }[] = [
  {
    label: "Ringkasan",
    items: [
      { href: "/mes", label: "Dashboard", icon: LayoutDashboard },
      { href: "/mes/monitoring-hasil-produksi", label: "Monitoring Produksi", icon: Activity },
      { href: "/mes/papan-posisi", label: "Papan Posisi", icon: MapPinned },
    ],
  },
  {
    label: "Input per Tahap",
    items: [
      { href: "/mes/input/buffing", label: "Input Buffing", icon: Disc3 },
      { href: "/mes/input/basecoat", label: "Input Basecoat", icon: PaintBucket },
      { href: "/mes/input/decal", label: "Input Decal", icon: Sticker },
      { href: "/mes/input/topcoat", label: "Input Topcoat", icon: SprayCan },
      { href: "/mes/input/assembly", label: "Input Assembly", icon: Wrench },
    ],
  },
  {
    label: "Operasi",
    items: [
      { href: "/mes/produksi", label: "Produksi (umum)", icon: Factory },
      { href: "/mes/perpindahan", label: "Perpindahan", icon: ArrowLeftRight },
      { href: "/mes/qc", label: "Quality Control", icon: ShieldCheck },
      { href: "/mes/finished-goods", label: "Finished Goods", icon: PackageCheck },
      { href: "/mes/scan-fg", label: "Scan Barcode FG", icon: ScanBarcode },
      { href: "/mes/label-fg", label: "Label FG", icon: Printer },
      { href: "/mes/pengiriman", label: "Pengiriman", icon: Truck },
      { href: "/mes/rework", label: "Rework & Scrap", icon: RotateCcw },
      { href: "/mes/stok-bersama", label: "WIP Stok Bersama", icon: Boxes },
      { href: "/mes/downtime", label: "Downtime", icon: TimerOff },
      { href: "/mes/data-harian", label: "Data Harian", icon: NotebookPen },
    ],
  },
  {
    label: "Perencanaan",
    items: [
      { href: "/mes/jadwal", label: "Jadwal Produksi", icon: CalendarRange },
      { href: "/mes/spk", label: "Surat Perintah Kerja", icon: ClipboardList },
      { href: "/mes/realisasi", label: "Realisasi Harian", icon: TrendingUp },
      { href: "/mes/selisih", label: "Analisis Selisih", icon: SearchCheck },
      { href: "/mes/riwayat-selisih", label: "Riwayat Selisih", icon: History },
      { href: "/mes/pengaturan/kapasitas", label: "Kapasitas", icon: Gauge },
      { href: "/mes/pengaturan/jadwal", label: "Pengaturan Jadwal", icon: CalendarCog },
    ],
  },
  {
    label: "Laporan",
    items: [
      { href: "/mes/riwayat", label: "Riwayat & Log", icon: ScrollText },
      { href: "/mes/laporan", label: "Laporan Produksi", icon: FileBarChart },
      { href: "/mes/wip", label: "WIP Monitoring", icon: Layers },
      { href: "/mes/laporan-rework-scrap", label: "Rework & Scrap", icon: ChartColumnBig },
    ],
  },
  {
    label: "Administrasi",
    adminOnly: true,
    items: [{ href: "/mes/master", label: "Master Data", icon: Settings2 }],
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== "/mes" && pathname.startsWith(`${href}/`));
}

function visibleGroups(isAdmin: boolean) {
  return GROUPS.filter((g) => !g.adminOnly || isAdmin);
}

export function MesSidebarNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="Navigasi MES">
      {visibleGroups(isAdmin).map((group) => (
        <div key={group.label} className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {group.label}
          </p>
          {group.items.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function MesMobileNav({
  isAdmin,
  userName,
  userEmail,
}: {
  isAdmin: boolean;
  userName: string;
  userEmail: string;
}) {
  const pathname = usePathname();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Buka navigasi">
          <Menu />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="normal-case">
          <span className="block truncate text-sm font-medium text-foreground">{userName}</span>
          <span className="block truncate font-normal">{userEmail}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visibleGroups(isAdmin).map((group) => (
          <div key={group.label}>
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <DropdownMenuItem key={item.href} asChild>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(active && "bg-primary/10 text-primary focus:bg-primary/10 focus:text-primary")}
                  >
                    <Icon />
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/beranda">
            <Home />
            Beranda
          </Link>
        </DropdownMenuItem>
        <form action={logout}>
          <DropdownMenuItem asChild destructive>
            <button type="submit" className="w-full">
              <LogOut />
              Keluar
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
