import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mostrada em Ajustes > Conta.
  env: { NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version ?? "dev" },
  async headers() {
    return [
      {
        // O service worker nunca pode ficar preso em cache, senão o app não se atualiza.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
