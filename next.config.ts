import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Evidence and run artefacts are written to storage/ by the server-side
  // runner. Never expose that directory through the bundler.
  outputFileTracingExcludes: {
    '*': ['./storage/**/*'],
  },
}

export default nextConfig