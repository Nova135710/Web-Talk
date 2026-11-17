import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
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
        homePage: fileURLToPath(new URL("./homePage.html", import.meta.url)),
        forgot: fileURLToPath(new URL("./forgot.html", import.meta.url)),
        reset: fileURLToPath(new URL("./reset.html", import.meta.url))
      }
    }
  }
});