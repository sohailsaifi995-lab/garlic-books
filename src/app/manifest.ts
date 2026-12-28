import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garlic Books",
    short_name: "Garlic Books",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#7a1e20",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
