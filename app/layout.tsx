import type { Metadata } from "next";
import TopBar from "./TopBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Picking App",
  description: "A small order-picking app",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <TopBar />
        {children}
      </body>
    </html>
  );
}
