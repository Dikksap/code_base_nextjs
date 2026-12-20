import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Kelas kontainer halaman lebar & ringkas untuk seluruh halaman MES. */
export const pageContainerClass =
  "mx-auto w-full max-w-[1800px] flex-1 space-y-5 px-4 py-4 sm:px-5 lg:px-6 xl:px-8";

export function PageHeader({
  title,
  description,
  icon: IconComponent,
  actions,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 border-b pb-4",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        {IconComponent ? (
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconComponent className="size-4" />
          </div>
        ) : null}
        <div className="space-y-0.5">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
          {description ? (
            <p className="max-w-4xl text-sm text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
