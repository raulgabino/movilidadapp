import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MovilidadApp — Estudios de Impacto Vial",
  description:
    "Aforos, indicadores, planimetría y documento técnico de estudios de impacto vial.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
