// Cuba Feliz: Stripe signed webhook.
// Successful donations are recorded only after verified server-side Stripe events.
import {createHmac,timingSafeEqual} from "node:crypto";
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function verify(raw,header,secret){
 if(!secret||!header)return false;
 const fields=header.split(",").map(s=>s.trim());
 const stamp=fields.find(s=>s.startsWith("t="))?.slice(2);
 const values=fields.filter(s=>s.startsWith("v1=")).map(s=>s.slice(3));
 if(!/^\d+$/.test(stamp||"")||!values.length||Math.abs(Date.now()/1000-Number(stamp))>300)return false;
 const expected=createHmac("sha256",secret).update(stamp+"."+raw).digest("hex");
 return values.some(sig=>{
  if(!/^[0-9a-f]{64}$/i.test(sig))return false;
  return timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(sig,"hex"));
 });
}
export default async function handler(request){
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const context=process.env.CONTEXT||process.env.NETLIFY_CONTEXT||"production";
 const preview=["deploy-preview","branch-deploy","dev"].includes(context);
 const secret=context==="production"?process.env.STRIPE_WEBHOOK_SECRET_LIVE:preview?process.env.STRIPE_WEBHOOK_SECRET_TEST:null;
 if(!secret)return json({error:"Webhook not configured"},503);
 const raw=await request.text();
 if(raw.length>256000)return json({error:"Payload too large"},413);
 if(!verify(raw,request.headers.get("stripe-signature"),secret))return json({error:"Bad signature"},400);
 let event;
 try{event=JSON.parse(raw)}catch{return json({error:"Invalid event"},400)}
 if(!["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event?.type))return json({received:true});
 const session=event?.data?.object||{};
 if(session.metadata?.purpose!=="gota_de_felicidad"||session.payment_status!=="paid")return json({received:true});
 const live=context==="production";
 if(Boolean(event.livemode)!==live||!/^(cs_)/.test(session.id||"")||session.currency!=="usd"||!Number.isSafeInteger(session.amount_total)||session.amount_total<100)
  return json({error:"Unexpected session metadata"},400);
 const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!/^https:\/\/[^/]+\.supabase\.co$/.test(base||"")||!key)return json({error:"Donation ledger not configured"},503);
 const body={
  stripe_session_id:session.id,
  stripe_payment_intent_id:typeof session.payment_intent==="string"?session.payment_intent:null,
  amount_usd:session.amount_total/100,
  currency:"usd",
  status:"paid",
  is_test:!event.livemode,
  donor_email:session.customer_details?.email||null,
  stripe_event_id:event.id,
  updated_at:new Date().toISOString()
 };
 try{
  const r=await fetch(base+"/rest/v1/cf_stripe_donations?on_conflict=stripe_session_id",{
   method:"POST",
   headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},
   body:JSON.stringify(body)
  });
  if(!r.ok){console.error("Donation ledger failed",r.status);return json({error:"Unable to record payment"},503)}
  return json({received:true});
 }catch(e){console.error("Donation ledger unavailable");return json({error:"Database unavailable"},503)}
}
