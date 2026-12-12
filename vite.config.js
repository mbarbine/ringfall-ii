// vite.config.js
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: { input: ["index.html", "exhibition.html"] },
  },
});
