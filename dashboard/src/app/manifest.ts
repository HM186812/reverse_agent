import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mission Control — Gemini Self-Evolving Agent",
    short_name: "Mission Control",
    description:
      "Localhost AI Mission Control & Reviewer Web App powered by Gemini CLI and Google OAuth",
    start_url: "/chat",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#090d16",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
