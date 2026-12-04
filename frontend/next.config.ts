import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

// Pin Turbopack root to the repo folder (one level up). That still stops it
// picking up ~/package-lock.json and spawning hundreds of Node workers, and it
// lets it read packages/shared, which Turbopack won't resolve outside its root.
const appRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(appRoot, '..');
// Use 127.0.0.1 (not "localhost") for the dev proxy target: on macOS, Node
// resolves "localhost" to IPv6 ::1 first, and if the backend only listens on
// IPv4 the proxy floods with ECONNREFUSED ::1 before falling back.
const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || 'http://127.0.0.1:5002')
  .replace(/\/$/, '');

// DESKTOP_EXPORT=1 builds plain static files for the Electron desktop app
// (see desktop/). Static export can't use rewrites; in the desktop app the
// Electron main process forwards /api calls to the backend instead.
const buildingForDesktop = process.env.DESKTOP_EXPORT === '1';

const nextConfig: NextConfig = buildingForDesktop
  ? {
      transpilePackages: ['@thalai/shared'],
      turbopack: { root: repoRoot },
      output: 'export',
      distDir: 'out-desktop',
      trailingSlash: true,
    }
  : {
      transpilePackages: ['@thalai/shared'],
      turbopack: { root: repoRoot },
      async rewrites() {
        return [
          {
            source: '/api/:path*',
            destination: `${apiBaseUrl}/api/:path*`,
          },
        ];
      },
    };

export default nextConfig;
