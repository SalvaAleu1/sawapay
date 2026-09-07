import { NextRequest } from "next/server";
import { apiError,apiSuccess,handleApiError } from "@/lib/apiResponse";
import { deliverPendingNotifications } from "@/lib/notifications";
export async function POST(req:NextRequest){
 try{
  const expected=process.env.NOTIFICATION_DELIVERY_SECRET;
  if(!expected || req.headers.get("authorization")!==\`Bearer \${expected}\`) return apiError(401,"UNAUTHORIZED","Invalid notification delivery credential.");
  const results=await deliverPendingNotifications(50);
  return apiSuccess({processed:results.length,delivered:results.filter(result=>result.delivered).length});
 }catch(error){return handleApiError(error);}
}
