/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-contained server for the Docker image (deploy/compose.yaml).
  output: "standalone",
  experimental: {
    // Bank statements (Ajustes › Importar extratos) are posted to a server action, up to 10 MB.
    serverActions: { bodySizeLimit: "11mb" },
    // For how long, in seconds, a visited (dynamic) or prefetched (static) screen reopens at once, without
    // asking the server. Every action that saves something throws these copies away (lib/changed.ts), so
    // this only limits what comes from outside: the partner, the WhatsApp bot and the banks.
    staleTimes: { dynamic: 60, static: 60 },
  },
  // PDF statements: pdf.js loads its own modules at run time, so it stays a plain Node package.
  serverExternalPackages: ["unpdf"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
