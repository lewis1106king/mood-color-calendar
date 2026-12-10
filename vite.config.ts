import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/mood-color-calendar/",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/*.png"],
      manifest: {
        name: "감정 달력",
        short_name: "감정 달력",
        description: "하루 한 줄로 칠하는 감정 색깔 달력. 기록은 이 기기에만 남습니다.",
        lang: "ko",
        dir: "ltr",
        display: "standalone",
        orientation: "portrait",
        start_url: "/mood-color-calendar/",
        scope: "/mood-color-calendar/",
        background_color: "#f6f1e8",
        theme_color: "#f6f1e8",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2,json,onnx,png,txt}"],
        navigateFallback: "index.html",
      },
    }),
  ],
});
