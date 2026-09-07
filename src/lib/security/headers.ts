export function sawapaySecurityHeaders(production: boolean): Record<string, string> {
  return {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), usb=(), payment=(self)",
    "cross-origin-opener-policy": "same-origin",
    ...(production
      ? { "strict-transport-security": "max-age=31536000; includeSubDomains" }
      : {})
  };
}
