import { networkInterfaces } from "node:os";

// `next dev` refuses its own scripts and hot reload to any host but localhost, which leaves the
// panel stuck on "Loading..." when opened by network address. Allow this machine's addresses.
const ownAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === "IPv4" && !net.internal)
  .map((net) => net.address);

/**
 * Browser security headers for every page and proxied path. Fixed rules (no per-request nonce), so pages
 * stay pre-built:
 *  - scripts and styles only from this panel. Inline ones stay allowed because Next.js writes inline
 *    bootstrap scripts into pre-built pages; a per-request nonce would remove that need but would make
 *    every page render on each request. React escapes everything it shows, and no page injects HTML.
 *  - pictures and videos from this panel (uploads come through its /uploads proxy) or any HTTPS address,
 *    because a product may use a picture link from another site;
 *  - requests only to this panel (the API is reached through its /api/v1/admin proxy);
 *  - no plugins, no <base> changes, forms only to this panel, and no other site may frame the panel;
 *  - no camera, microphone, location or payment features;
 *  - production also tells browsers to use HTTPS only (one year, this host only) and to upgrade any
 *    plain-HTTP link on the page.
 * Development additionally allows eval (React's dev tools need it) and websockets (hot reload).
 */
export function securityHeaders(mode = process.env.NODE_ENV) {
  const isDev = mode === 'development';
  const isProduction = mode === 'production';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProduction ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
    ...(isProduction ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
  ];
}

const nextConfig = {
  allowedDevOrigins: ownAddresses,
  headers() {
    return [{ source: '/:path*', headers: securityHeaders() }];
  },
  output: "standalone",
  // Match the existing client timeout for video uploads.
  experimental: { proxyTimeout: 180_000 },
  rewrites() {
    const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
    if (!configured && process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_API_BASE_URL must be set before building the admin proxy.");
    }
    const target = new URL(configured || "http://localhost:4000");
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
        target.pathname !== '/' || target.search || target.hash) {
      throw new Error("NEXT_PUBLIC_API_BASE_URL must be an HTTP(S) origin without credentials or a path.");
    }
    return [
      { source: "/api/v1/admin/:path*", destination: `${target.origin}/api/v1/admin/:path*` },
      { source: "/uploads/:path*", destination: `${target.origin}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
