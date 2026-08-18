import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Sanity's studio bundle pulls in `swr`, which ships a react-server build
  // with no default export. Bundling it into the Server Component graph
  // (sanity.config.ts is imported by a Server Component) breaks the build;
  // externalizing lets it load through native `require` instead.
  serverExternalPackages: ["sanity", "next-sanity"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
    ],
  },
};

export default nextConfig;
