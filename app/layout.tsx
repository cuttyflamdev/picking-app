import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Picking App",
  description: "A small order-picking app",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
