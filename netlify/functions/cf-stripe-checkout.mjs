// Cuba Feliz: Stripe Checkout server-side endpoint.
// Safe by default: production requires an explicit live enable + live key.
// Tests are limited to Netlify preview/branch/dev contexts.
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
function settings(){
 const context=process.env.CONTEXT||process.env.NETLIFY_CONTEXT||"production";
 const preview=["deploy-preview","branch-deploy","dev"].includes(context);
 if(context==="production"&&process.env.CF_STRIPE_LIVE_ENABLED==="true"&&/^sk_live_/.test(process.env.STRIPE_SECRET_KEY_LIVE||""))
  return {enabled:true,mode:"live",key:process.env.STRIPE_SECRET_KEY_LIVE};
 if(preview&&process.env.CF_STRIPE_TEST_ENABLED==="true"&&/^sk_test_/.test(process.env.STRIPE_SECRET_KEY_TEST||""))
  return {enabled:true,mode:"test",key:process.env.STRIPE_SECRET_KEY_TEST};
 return {enabled:false,mode:"unavailable"};
}
function amountInCents(value){
 if(typeof value!=="number"||!Number.isFinite(value)||value<1||value>100000)return null;
 const cents=Math.round(value*100);
 if(Math.abs(value*100-cents)>0.000001)return null;
 return cents;
}
export default async function handler(request){
 if(request.method==="GET"){
  const cfg=settings();
  return json({enabled:cfg.enabled,mode:cfg.mode,currency:"USD"});
 }
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const cfg=settings();
 if(!cfg.enabled)return json({error:"Los pagos con tarjeta todavía no están habilitados."},503);
 const url=new URL(request.url);
 const requestOrigin=request.headers.get("origin");
 if(requestOrigin&&requestOrigin!==url.origin)return json({error:"Origen no permitido"},403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return json({error:"Formato no válido"},415);
 const raw=await request.text();
 if(raw.length>2500)return json({error:"Solicitud demasiado grande"},413);
 let payload;
 try{payload=JSON.parse(raw)}catch{return json({error:"Solicitud no válida"},400)}
 const cents=amountInCents(payload?.amount_usd);
 if(cents===null||payload?.currency!=="USD"||payload?.purpose!=="gota_de_felicidad")
  return json({error:"Importe de donación no válido"},400);
 const data=new URLSearchParams();
 data.set("mode","payment");
 data.set("payment_method_types[0]","card");
 data.set("line_items[0][price_data][currency]","usd");
 data.set("line_items[0][price_data][unit_amount]",String(cents));
 data.set("line_items[0][price_data][product_data][name]","Gota de Felicidad - Cuba Feliz");
 data.set("line_items[0][quantity]","1");
 data.set("payment_intent_data[metadata][source]","cuba-feliz-web");
 data.set("payment_intent_data[metadata][purpose]","gota_de_felicidad");
 data.set("metadata[source]","cuba-feliz-web");
 data.set("metadata[purpose]","gota_de_felicidad");
 data.set("metadata[amount_usd]",(cents/100).toFixed(2));
 data.set("success_url",url.origin+"/stripe-resultado.html?resultado=regreso");
 data.set("cancel_url",url.origin+"/index.html#pagina/gotas-de-felicidad");
 const id=String(payload?.request_id||"");
 const headers={authorization:"Bearer "+cfg.key,"content-type":"application/x-www-form-urlencoded"};
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
  headers["Idempotency-Key"]="cf-gota-"+id;
 try{
  const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers,body:data});
  const result=await response.json().catch(()=>({}));
  if(!response.ok){
   console.error("Stripe Checkout API error",response.status,result?.error?.code||"unknown");
   return json({error:"Stripe todavía no pudo iniciar la sesión de pago."},502);
  }
  const destination=new URL(result.url||"");
  if(destination.protocol!=="https:"||destination.hostname!=="checkout.stripe.com")
   return json({error:"Respuesta inesperada de Stripe."},502);
  return json({url:destination.href,mode:cfg.mode});
 }catch(err){
  console.error("Stripe Checkout unavailable",String(err?.message||"Network error"));
  return json({error:"No pudimos contactar a Stripe. Inténtalo de nuevo."},502);
 }
}
