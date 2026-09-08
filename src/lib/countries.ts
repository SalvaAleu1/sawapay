export const SAWAPAY_COUNTRIES = [
  { code: "SS", name: "South Sudan", dialCode: "+211" },
  { code: "BI", name: "Burundi", dialCode: "+257" },
  { code: "CD", name: "DR Congo", dialCode: "+243" },
  { code: "KE", name: "Kenya", dialCode: "+254" },
  { code: "RW", name: "Rwanda", dialCode: "+250" },
  { code: "SO", name: "Somalia", dialCode: "+252" },
  { code: "TZ", name: "Tanzania", dialCode: "+255" },
  { code: "UG", name: "Uganda", dialCode: "+256" }
] as const;

export function normalizeInternationalPhone(dialCode: string, localNumber: string) {
  const code = dialCode.replace(/[^+0-9]/g, "");
  let local = localNumber.replace(/\D/g, "");
  local = local.replace(/^0+/, "");
  return code + local;
}
