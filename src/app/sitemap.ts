import type { MetadataRoute } from "next";

const siteUrl = "https://sawapay.ltd";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    { path: "", priority: 1.0 },
    { path: "/personal", priority: 0.85 },
    { path: "/business", priority: 0.9 },
    { path: "/developers", priority: 0.9 },
    { path: "/pricing", priority: 0.8 },
    { path: "/security", priority: 0.7 }
  ];

  return routes.map(({ path, priority }) => ({
    url: `${siteUrl}${path}`,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority
  }));
}
