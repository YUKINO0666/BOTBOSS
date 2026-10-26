import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Playwright must not be bundled.
  //
  // The route that starts a run launches a browser, and Playwright finds its
  // browsers on disk at runtime — a bundled copy would look for them inside
  // `.next/` and find nothing. The package is also not meant to be bundled:
  // it loads native helpers and reads its own registry. So it stays an
  // external dependency of the server build, the way Node would load it.
  serverExternalPackages: ['playwright', 'playwright-core'],
  // Evidence and run artefacts are written to storage/ by the server-side
  // runner. Never expose that directory through the bundler.
  outputFileTracingExcludes: {
    '*': ['./storage/**/*'],
  },
}

export default nextConfig