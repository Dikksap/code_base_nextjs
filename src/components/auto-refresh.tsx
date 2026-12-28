"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Muat ulang data server secara berkala; berhenti saat tab tersembunyi. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
