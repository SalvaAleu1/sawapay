import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // OpenNext/Cloudflare needs Prisma's workerd-specific exports preserved.
  // Without these externals, database-backed routes can boot-fail in Workers.
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
  experimental: {
    serverActions: {
      // KYC/KYB accepts multiple files up to 10 MB each. Keep this above
      // the aggregate form payload while storage validation still enforces
      // the per-document 10 MB ceiling.
      bodySizeLimit: "24mb"
    }
  }
};

export default nextConfig;

initOpenNextCloudflareForDev();
