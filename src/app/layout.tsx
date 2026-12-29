import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  title: "Ensamblia | Tu próximo PC, todo encaja",
  description: "Cotiza un PC compatible con tu presupuesto. Compara componentes entre una o varias tiendas con Ensamblia.",
};

// Aplica el tema guardado antes del primer pintado, para que no parpadee.
const applyTheme = `try{var t=localStorage.getItem("ensamblia-theme")||localStorage.getItem("solotodo-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" className={archivo.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: applyTheme }} /></head>
      <body>{children}</body>
    </html>
  );
}
