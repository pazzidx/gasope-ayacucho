import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GASOPE Ayacucho — Precios de Combustible en Huamanga",
  description:
    "Consulta, compara y reporta precios de combustible en tiempo real en los 5 distritos metropolitanos de Huamanga, Ayacucho.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-[#0F172A] selection:bg-teal-100 selection:text-teal-900">
        {children}
      </body>
    </html>
  );
}
