import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { getSessionUser } from "@/lib/api-keys";

export const metadata: Metadata = {
  title: {
    default: "GrantAtlas — Research Grants & Fellowships Search Engine",
    template: "%s | GrantAtlas",
  },
  description:
    "Discover research grants, fellowships, travel funding, scholarships, and awards across Indian and international institutions. Powered by hybrid search, REST API, and MCP.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <SiteHeader user={user} />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
