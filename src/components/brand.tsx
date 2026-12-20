import Link from "next/link";
import { HardHat } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({
  href,
  subtitle = true,
  className,
}: {
  href?: string;
  subtitle?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <HardHat className="size-5" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-semibold tracking-tight">MES Helm</span>
        {subtitle ? (
          <span className="text-[11px] font-normal text-muted-foreground">Sistem Produksi</span>
        ) : null}
      </span>
    </>
  );
  const cls = cn("inline-flex items-center gap-2.5 rounded-md", className);
  return href ? (
    <Link href={href} className={cls}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  );
}
