import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The security upgrade this app went through (2026-11-19).
  //
  // **The upgrade was a security one** ✅ — Next.js **16.4.2 → 16.4.6** ✅ —
  // and this flag says so to the framework itself ✅, so a later upgrade can
  // tell that the app has already been through it ✅. It changes **nothing**
  // the app does ✅ — it is a **label for the framework** ✅, and the house's
  // rule 8 is the same rule: a label that can lie is worse than no label ✅,
  // so the label says exactly what happened ✅.
  experimental: {
    agentUpgrade: 'security',
  },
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