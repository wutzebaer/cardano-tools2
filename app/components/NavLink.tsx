"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

const NavLink = ({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) => {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center gap-3 rounded-field px-3 py-2 text-sm transition-colors ${
        active ? "bg-base-300 font-semibold text-base-content" : "font-medium text-base-content/85 hover:bg-base-200 hover:text-base-content"
      }`}
    >
      {/* the mark of the page that is open: a cyan bar at the edge of the sidebar */}
      {active ? <span className="absolute inset-y-2 -left-4 w-[3px] rounded-r-full bg-primary shadow-[0_0_12px_rgb(34_211_238/0.7)]" /> : null}
      <span className={`flex size-5 items-center justify-center ${active ? "text-primary" : "text-icon"}`}>{icon}</span>
      {children}
    </Link>
  );
};

export default NavLink;
