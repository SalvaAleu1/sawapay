import type { MetadataRoute } from "next";

const siteUrl = "https://sawapay.ltd";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/api/",
        "/dashboard/",
        "/business/dashboard/",
        "/login",
        "/register",
        "/forgot-password",
        "/reset-password"
      ]
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl
  };
}
