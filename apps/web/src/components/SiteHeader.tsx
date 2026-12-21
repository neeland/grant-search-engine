import Link from "next/link";
import { Compass } from "lucide-react";

export function SiteHeader({
  user,
}: {
  user?: { email: string; role?: string | null } | null;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#e5e2da] bg-[#faf9f6]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f6b5b] text-white shadow-sm transition group-hover:bg-[#0a5346]">
            <Compass className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="font-display text-lg font-semibold tracking-tight text-stone-900">
              GrantAtlas
            </span>
            <span className="hidden sm:block text-[11px] uppercase tracking-[0.14em] text-stone-500">
              Research Funding Index
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
          <Link href="/grants" className="hover:text-[#0f6b5b] transition">
            Explore Grants
          </Link>
          <Link href="/funders" className="hover:text-[#0f6b5b] transition">
            Funders
          </Link>
          <Link href="/data" className="hover:text-[#0f6b5b] transition">
            API &amp; MCP
          </Link>
          <Link href="/submit" className="hover:text-[#0f6b5b] transition">
            Submit Grant
          </Link>
          <Link href="/pricing" className="hover:text-[#0f6b5b] transition">
            Pricing
          </Link>
          {user?.role === "admin" && (
            <Link
              href="/admin/review"
              className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 transition"
            >
              Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <Link
              href="/dashboard"
              className="rounded-lg bg-[#0f6b5b] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#0a5346] transition"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/auth"
                className="text-sm font-medium text-stone-700 hover:text-stone-900 px-2 py-1"
              >
                Sign in
              </Link>
              <Link
                href="/auth?mode=signup"
                className="rounded-lg bg-[#0f6b5b] px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#0a5346] transition"
              >
                Get Alerts
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
