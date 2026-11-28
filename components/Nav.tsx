"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

const LINKS = [
  { href: "/", label: "إضافة", match: (p: string) => p === "/" },
  { href: "/years", label: "التحليل", match: (p: string) => p.startsWith("/year") },
  { href: "/settings", label: "الإعدادات", match: (p: string) => p.startsWith("/settings") },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Button key={l.href} asChild variant={active ? "secondary" : "ghost"} size="sm">
            <Link href={l.href}>{l.label}</Link>
          </Button>
        );
      })}
    </nav>
  );
}
