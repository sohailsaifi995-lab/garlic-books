import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garlic Books",
    short_name: "Garlic Books",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f4ee",
    theme_color: "#1f5a3d",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
