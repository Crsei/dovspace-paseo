import { defineConfig } from "vite";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  optimizeDeps: {
    include: [
      "pdfjs-dist/legacy/build/pdf.mjs",
      "three",
      "lucide-react",
      "react",
      "react-dom",
      "@radix-ui/react-dialog",
    ],
  },
  server: { fs: { allow: ["."] } },
  build: { target: "es2022" },
});
