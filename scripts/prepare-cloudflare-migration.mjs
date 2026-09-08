import fs from "node:fs";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
pkg.engines = { node: ">=20.19.0" };
pkg.scripts["cf:build"] = "opennextjs-cloudflare build";
pkg.scripts.preview = "opennextjs-cloudflare build && opennextjs-cloudflare preview";
pkg.scripts.deploy = "opennextjs-cloudflare build && opennextjs-cloudflare deploy";
pkg.scripts["cf-typegen"] = "wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts";
pkg.dependencies["@prisma/adapter-pg"] = "6.19.0";
pkg.dependencies["@prisma/client"] = "6.19.0";
pkg.dependencies.next = "15.5.25";
pkg.dependencies.pg = "8.16.3";
pkg.devDependencies["@opennextjs/cloudflare"] = "1.20.2";
pkg.devDependencies["@types/pg"] = "8.15.5";
pkg.devDependencies.prisma = "6.19.0";
pkg.devDependencies.wrangler = "4.119.0";
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");

let schema = fs.readFileSync("prisma/schema.prisma", "utf8");
schema = schema.replace(
  'generator client {\n  provider = "prisma-client-js"\n}',
  'generator client {\n  provider   = "prisma-client-js"\n  engineType = "client"\n}'
);
if (!schema.includes('engineType = "client"')) {
  throw new Error("Failed to configure Prisma JS engine");
}
fs.writeFileSync("prisma/schema.prisma", schema);

fs.writeFileSync(
  "src/lib/db.ts",
  `import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getServerEnv } from "@/lib/config/env";

const env = getServerEnv();

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaAdapter?: PrismaPg;
};

const adapter =
  globalForPrisma.prismaAdapter ??
  new PrismaPg({
    connectionString: env.DATABASE_URL
  });

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaAdapter = adapter;
  globalForPrisma.prisma = prisma;
}
`
);

let nextConfig = fs.readFileSync("next.config.mjs", "utf8");
if (!nextConfig.includes("initOpenNextCloudflareForDev")) {
  nextConfig =
    'import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n\n' +
    nextConfig +
    '\ninitOpenNextCloudflareForDev();\n';
  fs.writeFileSync("next.config.mjs", nextConfig);
}

let gitignore = fs.readFileSync(".gitignore", "utf8");
for (const entry of [".open-next", ".dev.vars", ".dev.vars.*", ".wrangler", "cloudflare-env.d.ts"]) {
  if (!gitignore.split(/\r?\n/).includes(entry)) gitignore += entry + "\n";
}
fs.writeFileSync(".gitignore", gitignore);

fs.mkdirSync("public", { recursive: true });
fs.writeFileSync(
  "public/_headers",
  "/_next/static/*\n  Cache-Control: public,max-age=31536000,immutable\n"
);

fs.writeFileSync(
  "open-next.config.ts",
  'import { defineCloudflareConfig } from "@opennextjs/cloudflare";\n\nexport default defineCloudflareConfig();\n'
);

fs.writeFileSync(
  "wrangler.jsonc",
  JSON.stringify(
    {
      $schema: "node_modules/wrangler/config-schema.json",
      name: "sawapay",
      main: ".open-next/worker.js",
      compatibility_date: "2026-09-08",
      compatibility_flags: ["nodejs_compat"],
      assets: {
        directory: ".open-next/assets",
        binding: "ASSETS"
      },
      observability: {
        enabled: true
      }
    },
    null,
    2
  ) + "\n"
);
