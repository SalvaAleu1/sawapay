import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { linkedBusinessSchema, registerSchema } from "../src/lib/validation";
import { normalizeInternationalPhone } from "../src/lib/countries";

async function main(){
  assert.equal(normalizeInternationalPhone("+211","0922 507 799"),"+211922507799");

  const personal=registerSchema.safeParse({
    firstName:"Test",middleName:"Account",lastName:"Owner",dateOfBirth:"1995-01-01",
    nationalityCountryCode:"SS",email:"registration-check@example.test",phoneCountryCode:"+211",
    phoneNumber:"922507799",password:"StrongAccount123",confirmPassword:"StrongAccount123",
    accountType:"PERSONAL",countryCode:"SS",addressLine1:"Juba",city:"Juba",stateRegion:"Central Equatoria",
    registrationConsent:"on"
  });
  assert.equal(personal.success,true);

  const mismatch=registerSchema.safeParse({
    firstName:"Test",lastName:"Owner",dateOfBirth:"1995-01-01",nationalityCountryCode:"SS",
    email:"registration-check@example.test",phoneCountryCode:"+211",phoneNumber:"922507799",
    password:"StrongAccount123",confirmPassword:"DifferentAccount123",accountType:"PERSONAL",
    countryCode:"SS",addressLine1:"Juba",city:"Juba",stateRegion:"Central Equatoria",registrationConsent:"on"
  });
  assert.equal(mismatch.success,false);

  const linked=linkedBusinessSchema.safeParse({
    currentPassword:"StrongAccount123",legalBusinessName:"Test Business",businessType:"Company",
    industry:"Technology",businessEmail:"business@example.test",businessPhoneCountryCode:"+211",
    businessPhoneNumber:"922507799",registrationCountry:"SS",businessAddress:"Juba",businessCity:"Juba",
    representativeRole:"DIRECTOR",confirmation:"on"
  });
  assert.equal(linked.success,true);

  const user=await prisma.user.create({
    data:{
      email:"linked-model@example.test",phone:"+211900000099",passwordHash:"test",fullName:"Linked Model",
      firstName:"Linked",lastName:"Model",accountType:"PERSONAL",status:"ACTIVE",emailVerifiedAt:new Date(),
      countryCode:"SS",registrationConsentAt:new Date()
    }
  });
  await prisma.personalAccount.create({data:{userId:user.id,accountNumber:"SP999998"}});
  const business=await prisma.businessAccount.create({data:{userId:user.id,legalBusinessName:"Linked Model Business",accessMode:"LINKED_TO_PERSONAL"}});
  const reloaded=await prisma.user.findUniqueOrThrow({where:{id:user.id},include:{personalAccount:true,businessAccount:true}});
  assert.ok(reloaded.personalAccount);
  assert.ok(reloaded.businessAccount);
  assert.equal(reloaded.businessAccount?.accessMode,"LINKED_TO_PERSONAL");
  await prisma.user.delete({where:{id:user.id}});
  console.log("Registration and linked-business model verification passed.");
}

main().finally(()=>prisma.$disconnect()).catch((error)=>{console.error(error);process.exit(1);});
