import type { Metadata } from "next";
import { Antic, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = Antic({
  weight: "400",
  variable: "--font-sans-app",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono-app",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Voice Memory",
  description: "Simpan dan dengarkan kembali suara orang-orang terdekat.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
