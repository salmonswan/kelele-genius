import type { NextConfig } from "next";

// Read at build time on purpose. Both the image host below and the
// frame-ancestors header need a literal value in the built output, and a
// missing one should stop the build rather than produce a site whose images
// are all broken and whose preview pane is blank.
const cmsUrl = process.env.NEXT_PUBLIC_CMS_URL;
if (!cmsUrl) {
  throw new Error(
    "Missing NEXT_PUBLIC_CMS_URL. Set it in .env.local locally, and as a build argument in docker-compose.yml before deploying.",
  );
}
const cmsOrigin = new URL(cmsUrl).origin;

const nextConfig: NextConfig = {
  output: "standalone",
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
        hostname: new URL(cmsUrl).hostname,
      },
    ],
  },
  // Directus shows the live page inside a frame in its preview pane. A browser
  // refuses that unless the framed site names the framing origin here, and
  // Directus refuses to load it unless its own frame-src names the site. Both
  // sides have to agree or the pane is blank with no error on the page.
  //
  // frame-ancestors is the only directive set. Adding a wider policy here
  // would be a separate change with its own testing.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-ancestors 'self' ${cmsOrigin}`,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
