import type { MetadataRoute } from "next";

/** Manifesto do PWA: é o que permite instalar o Prumo na tela de início. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Prumo",
    short_name: "Prumo",
    description: "Gastos do cartão compartilhado e limites mensais",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3f2f0",
    theme_color: "#f3f2f0",
    categories: ["finance"],
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Compras", url: "/compras", icons: [{ src: "/icons/192.png", sizes: "192x192" }] },
      { name: "Limites", url: "/limites", icons: [{ src: "/icons/192.png", sizes: "192x192" }] },
      { name: "Ajustes", url: "/configuracoes", icons: [{ src: "/icons/192.png", sizes: "192x192" }] },
    ],
  };
}
