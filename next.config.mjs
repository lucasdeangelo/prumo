/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-contained server for the Docker image (deploy/compose.yaml).
  output: "standalone",
  // Bank statements (Ajustes › Importar extratos) are posted to a server action, up to 10 MB.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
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
