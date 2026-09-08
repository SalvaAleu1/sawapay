import fs from "node:fs";
import path from "node:path";

const roots = [
  "src/app/page.tsx",
  "src/app/personal/page.tsx",
  "src/app/business/page.tsx",
  "src/app/pricing/page.tsx",
  "src/app/security/page.tsx",
  "src/app/help/page.tsx",
  "src/app/login",
  "src/app/register",
  "src/app/forgot-password",
  "src/app/reset-password",
  "src/app/verify-email",
  "src/app/dashboard",
  "src/app/business/dashboard",
  "src/app/checkout",
  "src/app/pay",
  "src/app/m"
];

const excluded = new Set([
  path.normalize("src/app/dashboard/transactions/[id]/page.tsx")
]);

const rules = [
  { name: "sample personal account number", pattern: /\bSP\d{6,}\b/g },
  { name: "sample merchant code", pattern: /\bSPM\d{5,}\b/g },
  { name: "obsolete fixed fee percentage", pattern: /\b(?:2|3\.5|4\.5)%\b/g },
  { name: "hardcoded provider key", pattern: /\bmtn_momo\b/gi },
  { name: "hardcoded MTN provider name", pattern: /MTN Mobile Money/gi },
  { name: "internal revenue wording", pattern: /revenue account|revenue wallet|revenue is shared/gi },
  { name: "internal pricing mechanics", pattern: /operating cost|margin guardrail|risk buffer|network cost/gi },
  { name: "internal infrastructure wording", pattern: /database already supports|provider credentials|private compliance bucket|spec rule|retry-safe/gi },
  { name: "provider connection status", pattern: /provider (?:is )?(?:not configured|not connected)/gi },
  { name: "dead placeholder link", pattern: /href=["']#["']/g }
];

function collect(target: string): string[]{
  if(!fs.existsSync(target)) return [];
  const stat=fs.statSync(target);
  if(stat.isFile()) return target.endsWith(".tsx")?[target]:[];
  return fs.readdirSync(target,{withFileTypes:true}).flatMap((entry)=>collect(path.join(target,entry.name)));
}

const files=Array.from(new Set(roots.flatMap(collect))).filter((file)=>!excluded.has(path.normalize(file)) && !file.includes("/admin/") && !file.includes("/developers/"));
const failures=[];
for(const file of files){
  const content=fs.readFileSync(file,"utf8");
  for(const rule of rules){
    const hits=[...content.matchAll(rule.pattern)];
    if(hits.length) failures.push(`${file}: ${rule.name} (${hits.map(hit=>hit[0]).join(", ")})`);
  }
}
if(failures.length){
  console.error("Customer-facing UI copy guard failed:\n"+failures.join("\n"));
  process.exit(1);
}
console.log(`Customer-facing UI copy guard passed for ${files.length} files.`);
