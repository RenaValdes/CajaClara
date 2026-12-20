import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CajaClara",
  description: "Cuánto te deben, cuánto debes y cuánta plata vas a tener en 90 días.",
};

// Aplica el modo oscuro antes de pintar, si la persona lo eligió (por defecto, claro).
const scriptTema = `try{if(localStorage.getItem("cajaclara-tema")==="oscuro")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CL" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTema }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
