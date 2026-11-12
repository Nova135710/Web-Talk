import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

import react from "@vitejs/plugin-react";

export default defineConfig({
  // enables jsx and react fast refresh during development
  plugins: [react()],

  server: {
    // opens the login page when the npm run dev starts
    open: "/index.html"
  },

  // specified html builds
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        create: fileURLToPath(new URL("./create.html", import.meta.url)),
        homePage: fileURLToPath(new URL("./homePage.html", import.meta.url))
      }
    }
  }
});