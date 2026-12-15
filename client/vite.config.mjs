import tailwindcss from "@tailwindcss/vite";
export default {
  plugins: [tailwindcss()],
  server: { proxy: { "/api": "http://localhost:4100" } },
};
