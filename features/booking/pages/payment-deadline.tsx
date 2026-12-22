"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function PaymentDeadline({ refreshInMs }: { refreshInMs: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setTimeout(() => router.refresh(), refreshInMs + 250);
    return () => window.clearTimeout(timer);
  }, [refreshInMs, router]);

  return null;
}
