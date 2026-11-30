// Cuba Feliz - Stripe hosted Checkout using Supabase Edge Functions.
// No Stripe secrets are ever exposed to the browser. Fail closed by default.
const ALLOWED_ORIGINS=new Set(["https://cubafeliz.com","https://www.cubafeliz.com"]);
const CORS_METHODS="GET, POST, OPTIONS";
function cors(origin:string|null){
 return origin&&ALLOWED_ORIGINS.has(origin)?
 {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":CORS_METHODS,"Access-Control-Allow-Headers":"content-type, apikey, authorization, x-client-info","Vary":"Origin"}:{};
}
function json(data:unknown,status=200,origin:string|null=null):Response{
 return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...cors(origin)}});
}
function config(){
 const test=Deno.env.get("CF_STRIPE_MODE")==="test"&&Deno.env.get("CF_STRIPE_TEST_ENABLED")==="true";
 const live=Deno.env.get("CF_STRIPE_MODE")==="live"&&Deno.env.get("CF_STRIPE_LIVE_ENABLED")==="true";
 const key=test?Deno.env.get("STRIPE_SECRET_KEY_TEST"):live?Deno.env.get("STRIPE_SECRET_KEY_LIVE"):undefined;
 const mode=test?"test":live?"live":"unavailable";
 const valid=Boolean(key&&(test?key.startsWith("sk_test_"):live&&key.startsWith("sk_live_")));
 return {enabled:valid,mode:valid?mode:"unavailable",key:valid?key:""};
}
function cents(value:unknown):number|null{
 if(typeof value!=="number"||!Number.isFinite(value)||value<1||value>100000)return null;
 const x=Math.round(value*100);
 return Math.abs(value*100-x)<0.000001?x:null;
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("Origin");
 if(req.method==="OPTIONS"){
  if(!origin||!ALLOWED_ORIGINS.has(origin))return json({error:"Origen no permitido"},403);
  return new Response(null,{status:204,headers:{...cors(origin),"Access-Control-Max-Age":"3600"}});
 }
 if(origin&&!ALLOWED_ORIGINS.has(origin))return json({error:"Origen no permitido"},403);
 if(req.method==="GET"){
  const cfg=config();
  return json({enabled:cfg.enabled,mode:cfg.mode,currency:"USD"},200,origin);
 }
 if(req.method!=="POST")return json({error:"Método no permitido"},405,origin);
 if(!origin||!ALLOWED_ORIGINS.has(origin))return json({error:"Origen no permitido"},403,origin);
 const cfg=config();
 if(!cfg.enabled)return json({error:"El pago con tarjeta todavía no está habilitado."},503,origin);
 if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))
  return json({error:"Formato no válido"},415,origin);
 let body:Record<string,unknown>;
 try{
  const raw=await req.text();
  if(raw.length>2048)return json({error:"Solicitud demasiado grande"},413,origin);
  body=JSON.parse(raw);
  if(!body||Array.isArray(body)||typeof body!=="object")throw Error("invalid");
 }catch{return json({error:"Solicitud no válida"},400,origin)}
 const amount=cents(body.amount_usd);
 if(amount===null||body.currency!=="USD"||body.purpose!=="gota_de_felicidad")
  return json({error:"El importe debe estar entre $1 y $100,000 USD y tener hasta dos decimales."},400,origin);
 const params=new URLSearchParams();
 params.set("mode","payment");
 params.set("payment_method_types[0]","card");
 params.set("line_items[0][price_data][currency]","usd");
 params.set("line_items[0][price_data][unit_amount]",String(amount));
 params.set("line_items[0][price_data][product_data][name]","Gota de Felicidad - CLUB LUZ INC.");
 params.set("line_items[0][quantity]","1");
 params.set("metadata[source]","cuba-feliz-web");
 params.set("metadata[purpose]","gota_de_felicidad");
 params.set("metadata[amount_usd]",(amount/100).toFixed(2));
 params.set("payment_intent_data[metadata][purpose]","gota_de_felicidad");
 params.set("success_url","https://cubafeliz.com/stripe-resultado.html?resultado=regreso");
 params.set("cancel_url","https://cubafeliz.com/index.html#pagina/gotas-de-felicidad");
 const headers:Record<string,string>={"Authorization":"Bearer "+cfg.key,"Content-Type":"application/x-www-form-urlencoded"};
 const requestId=String(body.request_id||"");
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))
  headers["Idempotency-Key"]="cf-gotas-"+requestId;
 try{
  const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers,body:params});
  const result=await response.json().catch(()=>({}));
  if(!response.ok){
   console.error("Stripe checkout error",response.status,result?.error?.code||"unknown");
   return json({error:"Stripe no pudo iniciar el pago. Revisa la configuración de la cuenta."},502,origin);
  }
  const destination=new URL(String(result.url||""));
  if(destination.protocol!=="https:"||destination.hostname!=="checkout.stripe.com")
   return json({error:"Respuesta de Stripe no reconocida"},502,origin);
  return json({url:destination.href,mode:cfg.mode},200,origin);
 }catch(err){
  console.error("Stripe session failed",String(err instanceof Error?err.message:err));
  return json({error:"No pudimos conectar con Stripe."},502,origin);
 }
});
