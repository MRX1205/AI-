"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", label: "仪表盘" },
  { href: "/rules", label: "监控规则" },
  { href: "/hot", label: "热点列表" },
  { href: "/alerts", label: "告警中心" },
];

export function TopNav() {
  const pathname = usePathname();
  return (
    <nav className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100/80 bg-white/75 px-5 py-4 shadow-[0_10px_30px_rgba(56,148,255,0.14)] backdrop-blur">
      <div className="text-sm font-semibold tracking-wide text-sky-900">Hot Monitor</div>
      <div className="flex flex-wrap items-center gap-2">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-xl px-3 py-1.5 text-sm transition ${
                active
                  ? "bg-sky-500 text-white shadow-[0_6px_16px_rgba(56,148,255,0.35)]"
                  : "bg-white/70 text-sky-900 hover:bg-sky-50"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
