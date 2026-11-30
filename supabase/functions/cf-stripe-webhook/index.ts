// Cuba Feliz - Stripe webhook for Supabase Edge Functions.
// Only Stripe-signed, paid events may create records. No anonymous DB policies.
function respond(data:unknown,status=200):Response{
 return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
const encoder=new TextEncoder();
function fromHex(s:string):Uint8Array{
 return Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
}
function safeEquals(a:Uint8Array,b:Uint8Array):boolean{
 if(a.length!==b.length)return false;
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 return diff===0;
}
async function verify(body:string,header:string,secret:string):Promise<boolean>{
 const components=header.split(",").map(x=>x.trim());
 const timestamp=components.find(x=>/^t=/.test(x))?.slice(2)||"";
 const signatures=components.filter(x=>/^v1=/.test(x)).map(x=>x.slice(3));
 if(!/^\d+$/.test(timestamp)||!signatures.length)return false;
 if(Math.abs(Date.now()/1000-Number(timestamp))>300)return false;
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(timestamp+"."+body)));
 return signatures.some(s=>/^[0-9a-f]{64}$/i.test(s)&&safeEquals(fromHex(s),digest));
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return respond({error:"Método no permitido"},405);
 const mode=Deno.env.get("CF_STRIPE_MODE");
 const keyMode=mode==="test"&&Deno.env.get("CF_STRIPE_TEST_ENABLED")==="true"?"test":
  mode==="live"&&Deno.env.get("CF_STRIPE_LIVE_ENABLED")==="true"?"live":null;
 if(!keyMode)return respond({error:"Webhook no habilitado"},503);
 const secret=Deno.env.get(keyMode==="test"?"STRIPE_WEBHOOK_SECRET_TEST":"STRIPE_WEBHOOK_SECRET_LIVE");
 if(!secret?.startsWith("whsec_"))return respond({error:"Webhook no configurado"},503);
 const header=req.headers.get("Stripe-Signature")||"";
 const body=await req.text();
 if(body.length>256000)return respond({error:"Mensaje demasiado grande"},413);
 if(!await verify(body,header,secret))return respond({error:"Firma no válida"},400);
 let event:Record<string,any>;
 try{event=JSON.parse(body)}catch{return respond({error:"Evento inválido"},400)}
 if(!["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type))return respond({received:true});
 const session=event.data?.object;
 if(!session||session.metadata?.purpose!=="gota_de_felicidad"||session.payment_status!=="paid")
  return respond({received:true});
 if(Boolean(event.livemode)!==(keyMode==="live")||
    !/^cs_(?:test_|live_)[A-Za-z0-9]+$/.test(String(session.id||""))||
    session.currency!=="usd"||!Number.isSafeInteger(session.amount_total)||
    session.amount_total<100||session.amount_total>10000000)
  return respond({error:"Evento inesperado"},400);
 const base=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!base||!/^https:\/\/[A-Za-z0-9-]+\.supabase\.co$/.test(base)||!serviceKey)
  return respond({error:"Registro de donaciones no configurado"},503);
 const record={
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
  const response=await fetch(base+"/rest/v1/cf_stripe_donations?on_conflict=stripe_session_id",{
   method:"POST",
   headers:{"apikey":serviceKey,"Authorization":"Bearer "+serviceKey,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"},
   body:JSON.stringify(record)
  });
  if(!response.ok){console.error("Donation DB insert failed",response.status);return respond({error:"Registro no disponible"},503)}
  return respond({received:true});
 }catch(err){
  console.error("Donation DB inaccessible",String(err instanceof Error?err.message:err));
  return respond({error:"Registro no disponible"},503);
 }
});
