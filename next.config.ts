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

// Parsed once and reused below. A malformed value (missing scheme, stray
// characters) would otherwise throw a bare "Invalid URL" from `new URL`,
// which buries the message above that is meant to explain the problem.
let parsedCmsUrl: URL;
try {
  parsedCmsUrl = new URL(cmsUrl);
} catch {
  throw new Error(
    `NEXT_PUBLIC_CMS_URL is not a valid URL: "${cmsUrl}". It must be an absolute address such as https://cms-staging.fikia.app.`,
  );
}
const cmsOrigin = parsedCmsUrl.origin;
// The image host must be reached over whatever protocol the CMS actually
// uses. Pinning "https" here would 400 every image if Directus is ever
// reached over plain http.
const cmsProtocol = parsedCmsUrl.protocol === "http:" ? "http" : "https";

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
        protocol: cmsProtocol,
        hostname: parsedCmsUrl.hostname,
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
