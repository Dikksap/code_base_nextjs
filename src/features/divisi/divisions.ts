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

export type TabPart = "beranda" | "periksa" | "input" | "rework" | "hasil";
const LABELS: Record<TabPart, string> = { beranda: "Beranda", periksa: "Periksa", input: "Input", rework: "Rework", hasil: "Hasil" };
/** Divisi yang memeriksa hasil divisi sebelumnya sebelum bisa dikerjakan. */
const CHECKS = ["basecoat", "decal", "topcoat", "qc"];

/** QC tidak punya input produksi; Buffing dan Assembly tidak punya pemeriksaan terima. */
export const hasTab = (slug: string, part: TabPart) =>
  part === "periksa" ? CHECKS.includes(slug) : part === "input" ? slug !== "qc" : true;

export const divisionTabs = (slug: string) =>
  (Object.keys(LABELS) as TabPart[])
    .filter((part) => hasTab(slug, part))
    .map((part) => ({ part, label: LABELS[part], href: part === "beranda" ? `/divisi/${slug}` : `/divisi/${slug}/${part}` }));
