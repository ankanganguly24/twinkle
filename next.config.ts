import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.TWINKLE_DIST_DIR ?? ".next",
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["@ffprobe-installer/ffprobe", "@ffmpeg-installer/ffmpeg"],
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./node_modules/@ffprobe-installer/*/ffprobe*",
      "./node_modules/@ffprobe-installer/*/package.json",
      "./node_modules/@ffmpeg-installer/*/ffmpeg*",
      "./node_modules/@ffmpeg-installer/*/package.json",
      "./src/app/fonts/*.woff2",
    ],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "img.youtube.com", pathname: "/vi/**" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(), camera=(self), microphone=(self)",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
