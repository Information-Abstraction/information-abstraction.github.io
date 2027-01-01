import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://information-abstraction.github.io",
  integrations: [
    react(),
    sitemap({
      filter: (page) =>
        !page.includes("/portfolio") && !page.includes("/night") && !page.includes("/grid"),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    ssr: {
      noExternal: ["@gusstone/concept-graph"],
    },
  },
});
