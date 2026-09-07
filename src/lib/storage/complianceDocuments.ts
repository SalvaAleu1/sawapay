import "server-only";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_TYPES = new Set(["image/jpeg","image/png","application/pdf"]);
const MAX_BYTES = 10 * 1024 * 1024;

export class ComplianceStorageNotConfiguredError extends Error {
  constructor() {
    super("Secure compliance document storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_KYC_BUCKET before submitting KYC/KYB documents.");
    this.name="ComplianceStorageNotConfiguredError";
  }
}
export function getComplianceStorageStatus(){ return { configured:Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_KYC_BUCKET), provider:"supabase" }; }
function client(){
  if(!getComplianceStorageStatus().configured) throw new ComplianceStorageNotConfiguredError();
  return createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
}
function safeName(name:string){ return name.replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100) || "document"; }
export function validateComplianceFile(file:File){
  if(!file || file.size<=0) throw new Error("A required document is empty.");
  if(file.size>MAX_BYTES) throw new Error("Each compliance document must be 10 MB or smaller.");
  if(!ALLOWED_TYPES.has(file.type)) throw new Error("Compliance documents must be PDF, JPEG, or PNG files.");
}
export async function uploadComplianceDocument(input:{scope:"kyc"|"kyb";ownerId:string;submissionId:string;documentType:string;file:File}){
  validateComplianceFile(input.file);
  const storageKey=\`\${input.scope}/\${input.ownerId}/\${input.submissionId}/\${input.documentType}-\${crypto.randomUUID()}-\${safeName(input.file.name)}\`;
  const bytes=Buffer.from(await input.file.arrayBuffer());
  const {error}=await client().storage.from(process.env.SUPABASE_KYC_BUCKET!).upload(storageKey,bytes,{contentType:input.file.type,upsert:false,cacheControl:"private, max-age=0"});
  if(error) throw new Error(\`Secure document upload failed: \${error.message}\`);
  return storageKey;
}
export async function deleteComplianceDocuments(storageKeys:string[]){
  if(!storageKeys.length || !getComplianceStorageStatus().configured) return;
  const {error}=await client().storage.from(process.env.SUPABASE_KYC_BUCKET!).remove(storageKeys);
  if(error) throw new Error(\`Secure document cleanup failed: \${error.message}\`);
}
export async function createComplianceDocumentSignedUrl(storageKey:string,expiresInSeconds=300){
  const {data,error}=await client().storage.from(process.env.SUPABASE_KYC_BUCKET!).createSignedUrl(storageKey,Math.min(Math.max(expiresInSeconds,60),600));
  if(error || !data?.signedUrl) throw new Error("Could not create a secure document access link.");
  return data.signedUrl;
}
