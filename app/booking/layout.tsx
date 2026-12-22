import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "ค้นหาการจอง | Letana Hotel",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function BookingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="wordmark" href="/" aria-label="Letana Hotel หน้าแรก">
            LETANA <span>HOTEL</span>
          </Link>
        </div>
      </header>
      {children}
    </>
  );
}
