import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KaBook — Credit Ledger",
    short_name: "KaBook",
    description: "Offline-first shop credit management ledger and customer portal",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f766e",
    icons: [],
  };
}
