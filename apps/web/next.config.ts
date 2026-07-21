import type { NextConfig } from "next";

function configuredOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const mapOrigin = configuredOrigin(process.env.NEXT_PUBLIC_MAP_STYLE_URL);
const supabaseOrigin = configuredOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const connectSources = [
  "'self'",
  "https://tiles.openfreemap.org",
  "https://*.openfreemap.org",
  mapOrigin,
  supabaseOrigin,
].filter((value): value is string => Boolean(value));
const mapAssetSources = [
  "https://tiles.openfreemap.org",
  "https://*.openfreemap.org",
  mapOrigin,
].filter((value): value is string => Boolean(value));

const nextConfig: NextConfig = {
  transpilePackages: ["@routenest/contracts"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(), camera=(), microphone=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              `img-src 'self' data: blob: ${mapAssetSources.join(" ")}`,
              `connect-src ${connectSources.join(" ")}`,
              "worker-src 'self' blob:",
              `font-src 'self' data: ${mapAssetSources.join(" ")}`,
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
