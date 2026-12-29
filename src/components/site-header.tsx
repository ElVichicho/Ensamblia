"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [["/", "Inicio"], ["/catalogo", "Catálogo"], ["/cotizador", "Cotizador"]];

function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("ensamblia-theme", root.dataset.theme); } catch {}
}

export default function SiteHeader() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="shell flex h-16 items-center gap-3 sm:gap-8">
        <Link href="/" aria-label="Ensamblia, inicio" className="flex items-center gap-2 rounded-md text-xl font-bold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-2xl">
          <Box className="size-6 text-primary sm:size-7" strokeWidth={1.8} /><span className="max-[420px]:sr-only">ensamblia</span>
        </Link>
        <nav aria-label="Navegación principal" className="ml-auto flex h-full items-center sm:gap-2">
          {links.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className={cn("relative flex h-full items-center rounded-md px-2.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:px-3",
                path === href && "text-foreground after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:bg-primary")}>{label}</Link>
          ))}
        </nav>
        <Button variant="ghost" size="icon" onClick={toggleTheme}>
          <Moon className="dark:hidden" /><Sun className="hidden dark:block" />
          <span className="sr-only">Cambiar entre tema claro y oscuro</span>
        </Button>
      </div>
    </header>
  );
}
