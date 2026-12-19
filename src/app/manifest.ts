import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Prumo",
    short_name: "Prumo",
    description: "Gastos do cartão compartilhado e limites mensais",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f2f0",
    theme_color: "#043d20",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
