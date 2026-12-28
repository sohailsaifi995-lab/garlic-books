import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garlic Books",
    short_name: "Garlic Books",
    start_url: "/",
    display: "standalone",
    background_color: "#2b1027",
    theme_color: "#2b1027",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
