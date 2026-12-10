import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // sito statico: la cartella out/ si può caricare su Vercel o su qualsiasi hosting
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
