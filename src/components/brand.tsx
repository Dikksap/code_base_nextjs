import Image from "next/image";
import Link from "next/link";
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
      <Image src="/logo.png" alt="" width={220} height={114} className="h-auto w-11 shrink-0" />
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
