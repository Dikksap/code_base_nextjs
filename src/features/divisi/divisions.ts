/** Halaman per divisi di `/divisi`. QC memegang dua proses: QC 1 dan QC 2. */
export interface Division { slug: string; label: string; pids: string[] }

export const DIVISIONS: Division[] = [
  { slug: "buffing", label: "Buffing", pids: ["P01"] },
  { slug: "basecoat", label: "Basecoat", pids: ["P02"] },
  { slug: "decal", label: "Decal", pids: ["P03"] },
  { slug: "topcoat", label: "Topcoat", pids: ["P04"] },
  { slug: "assembly", label: "Assembly", pids: ["P06"] },
  { slug: "qc", label: "QC", pids: ["P05", "P07"] },
];

export const findDivision = (slug: string): Division | undefined => DIVISIONS.find((d) => d.slug === slug);

export const divisionTabs = (slug: string) => [
  { href: `/divisi/${slug}`, label: "Beranda" },
  { href: `/divisi/${slug}/input`, label: "Input Produksi" },
  { href: `/divisi/${slug}/hasil`, label: "Hasil Produksi" },
];
