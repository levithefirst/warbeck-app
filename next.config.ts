import { execSync } from "node:child_process";
import type { NextConfig } from "next";

/** The code version, baked in at build time: it goes into the cache key, so a new build never serves results built by old code. */
function buildId(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12);
  try {
    const sha = execSync("git rev-parse --short=12 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const dirty = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() ? `-${Date.now().toString(36)}` : "";
    return sha + dirty;
  } catch {
    return Date.now().toString(36);
  }
}

const nextConfig: NextConfig = {
  // Replay fixtures are read from disk at request time; ship them with the server functions.
  outputFileTracingIncludes: {
    "/**": ["./fixtures/raw/**/*.json", "./fixtures/index/*.json"],
  },
  env: { WARBECK_BUILD_ID: buildId() },
  poweredByHeader: false,
  devIndicators: false,
};

export default nextConfig;
