import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ka Book — Credit Ledger",
    short_name: "Ka Book",
    description:
      "Offline-first shop credit management ledger and customer portal for Ghanaian shops.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F0E4",
    theme_color: "#1F6B4A",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
