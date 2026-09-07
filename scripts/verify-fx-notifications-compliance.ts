import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { executeExchange } from "../src/lib/exchange";
import { createNotification } from "../src/lib/notifications";
import { getComplianceStorageStatus } from "../src/lib/storage/complianceDocuments";
const prisma=new PrismaClient();
async function main(){
 const suffix=crypto.randomUUID().slice(0,8);
 const admin=await prisma.adminUser.create({data:{email:\`fx-admin-\${suffix}@sawapay.test\`,passwordHash:await bcrypt.hash("CI-Only-Password-123!",10),fullName:"FX Test Admin",role:"SUPER_ADMIN"}});
 for(const currency of [{code:"USD",name:"US Dollar",symbol:"$",decimals:2,isSettlement:true},{code:"SSP",name:"South Sudanese Pound",symbol:"SSP",decimals:2,isSettlement:false}]) await prisma.currency.upsert({where:{code:currency.code},update:{},create:currency});
 await prisma.exchangeRate.updateMany({where:{baseCurrencyCode:"SSP",quoteCurrencyCode:"USD",isActive:true},data:{isActive:false}});
 const rate=await prisma.exchangeRate.create({data:{baseCurrencyCode:"SSP",quoteCurrencyCode:"USD",buyRate:new Decimal("0.00125"),sellRate:new Decimal("0.00130"),setByAdminId:admin.id}});
 const user=await prisma.user.create({data:{email:\`fx-user-\${suffix}@sawapay.test\`,passwordHash:await bcrypt.hash("CI-Only-Password-123!",10),fullName:"FX Test User",accountType:"PERSONAL",status:"ACTIVE",countryCode:"SS",personalAccount:{create:{accountNumber:\`SP9\${Date.now().toString().slice(-8)}\`}},wallets:{create:{balances:{create:[{currencyCode:"SSP",balance:new Decimal("10000")},{currencyCode:"USD",balance:new Decimal("0")}]}}}},include:{wallets:true}});
 const result=await executeExchange({userId:user.id,fromCurrencyCode:"SSP",toCurrencyCode:"USD",amount:"800"});
 assert.equal(result.destinationAmount,"1"); assert.equal(result.rateUsed,"0.00125");
 const transaction=await prisma.transaction.findUniqueOrThrow({where:{id:result.transactionId},include:{exchangeExecution:true,journalEntries:{include:{lines:true}}}});
 assert.equal(transaction.status,"COMPLETED"); assert.equal(transaction.exchangeExecution?.rateSourceId,rate.id); assert.equal(transaction.journalEntries[0]?.lines.length,4);
 const wallet=await prisma.wallet.findUniqueOrThrow({where:{userId:user.id},include:{balances:true}});
 assert.equal(wallet.balances.find(b=>b.currencyCode==="SSP")?.balance.toString(),"9200"); assert.equal(wallet.balances.find(b=>b.currencyCode==="USD")?.balance.toString(),"1");
 const notification=await createNotification({userId:user.id,category:"security",title:"CI notification",body:"Notification outbox verification.",email:true});
 const delivery=await prisma.notificationDelivery.findFirstOrThrow({where:{notificationId:notification.id}});
 assert.equal(delivery.provider,"resend"); assert.equal(delivery.status,"SKIPPED"); assert.match(delivery.destinationMasked??"",/@sawapay\.test$/);
 assert.deepEqual(getComplianceStorageStatus(),{configured:false,provider:"supabase"});
 console.log("Phase 19-21 FX, notification, and compliance-storage verification passed.");
}
main().finally(async()=>prisma.$disconnect());
