/* Cuba Feliz: server-side Stripe Checkout adapter. No secret or live activation in browser. */
(function(){
'use strict';
const endpoint='https://fjhululvenojnvhickln.supabase.co/functions/v1/cf-stripe-checkout';
window.CF_STRIPE_STATUS=async function(){
 try{
  const response=await fetch(endpoint,{method:'GET',cache:'no-store',headers:{Accept:'application/json'}});
  if(!response.ok)return {enabled:false,mode:'unavailable'};
  const info=await response.json();
  return {enabled:info?.enabled===true,mode:info?.mode==='live'?'live':info?.mode==='test'?'test':'unavailable'};
 }catch{return {enabled:false,mode:'unavailable'}}
};
window.CF_STRIPE_CHECKOUT=async function(payload){
 const amount=Number(payload?.amount_usd);
 if(!Number.isFinite(amount)||amount<1||amount>100000||Math.abs(amount*100-Math.round(amount*100))>0.000001)
  throw Error('Selecciona una cantidad válida en USD.');
 const response=await fetch(endpoint,{
  method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
  body:JSON.stringify({purpose:'gota_de_felicidad',currency:'USD',amount_usd:amount,request_id:window.crypto?.randomUUID?.()||''})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'No pudimos iniciar el pago con Stripe.');
 const destination=new URL(data.url||'');
 if(destination.protocol!=='https:'||destination.hostname!=='checkout.stripe.com')
  throw Error('La respuesta de Stripe no es válida.');
 window.location.assign(destination.href);
};
})();
