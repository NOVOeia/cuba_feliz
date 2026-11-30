/* Cuba Feliz · Gotas de la Felicidad
   El sitio solo prepara una solicitud. No cobra ni envia SMS sin integraciones privadas.
   Adaptador seguro: window.CF_ZELLE_SEND_INSTRUCTIONS(payload) -> Promise<{ok:boolean}>
   Stripe: window.CF_STRIPE_CHECKOUT(payload) -> Promise<...>
   No colocar tokens ni webhooks privados de GHL en archivos publicos.
*/
(function () {
'use strict';
const root=document.getElementById('root');
if(!root)return;
const OFFICIAL_ZELLE=Object.freeze({
 recipient_name:'CLUB LUZ INC.',
 recipient_email:'ClubLuzInc@gmail.com',
 recipient_phone:'',
 qr_matrix_b64:'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/oj3R0v4BBM3ahaQQC6uQfokugF1APtGNdALq1H/h66AQS6cdQEEA/qqqqqv4AAOzR2sAADytd/aLOgDAqsinO3AJbvFBcweAVnBTNK6oAYgRngQNwBMqYswo6gBPI00QEhAH7ZIM5HeAHu0W/DdKAZjq66jgkAFs2s6bqQBm1c7C8IQBP+F+eP+ACRIBEFMVAJq7isr6uANHykWNRMAT8k/1U/QB2NxC8qYgD3q7lylcABA4cM9L8AFJelFHUwABovNhvrUAsp+vUZQQBerKa1BKAA2M0aObDAALUn2fCBAAvgQsbvmAPEBUqcykAmyx/sQ+YAAYax0DFwD+XDqrWuAEEWPFd8VALozj/XP8AXUxXTtUYAuuPSAfgIBBV8HeQcQD++cFKLyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',
 qr_size:53,
 qr_link:'https://enroll.zellepay.com/qr-codes/?data=eyJuYW1lIjoiQ0xVQiBMVVogSU5DLiIsInRva2VuIjoiY2x1Ymx1emluY0BnbWFpbC5jb20iLCJhY3Rpb24iOiJwYXltZW50In0='
});
function appendOfficialQR(z,box){
 const encoded=String(z.qr_matrix_b64||'');
 if(!encoded)return false;
 try{
  const n=Number(z.qr_size),bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  if(n!==53||bytes.length!==Math.ceil(n*n/8))return false;
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','cf-zelle-qr');
  svg.setAttribute('viewBox','0 0 '+n+' '+n);
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Código QR de Zelle de CLUB LUZ INC.');
  svg.setAttribute('shape-rendering','crispEdges');
  const background=document.createElementNS(ns,'rect');
  background.setAttribute('width',String(n));background.setAttribute('height',String(n));background.setAttribute('fill','#fff');
  svg.append(background);
  const darkAt=(y,x)=>Boolean((bytes[Math.floor((y*n+x)/8)]>>(7-((y*n+x)%8)))&1);
  let paths='';
  for(let y=0;y<n;y++){
   let x=0;
   while(x<n){
    if(!darkAt(y,x)){x++;continue;}
    const start=x;
    while(x<n&&darkAt(y,x))x++;
    const w=x-start;
    paths+='M'+start+' '+y+'h'+w+'v1h-'+w+'z';
   }
  }
  const ink=document.createElementNS(ns,'path');
  ink.setAttribute('fill','#000');ink.setAttribute('d',paths);svg.append(ink);
  box.append(svg);
  return true;
 }catch(e){console.warn('No fue posible dibujar el QR oficial de Zelle');return false;}
}
const escapeHTML=value=>String(value==null?'':value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const style=document.createElement('style');
style.id='cf-gotas-sms-ui';
style.textContent=[
'#root .cf-gotas-stage{border-top:1px solid #e8dfea;margin-top:24px;padding-top:22px}',
'#root .cf-gotas-stage[hidden],#root .cf-gotas-sms[hidden],#root .cf-gotas-stripe[hidden],#root .cf-gotas-sms-details[hidden]{display:none!important}',
'#root .cf-gotas-stage h4{color:#381b53;font:700 21px Outfit,sans-serif;line-height:1.25;margin:0 0 8px}',
'#root .cf-gotas-stage h5{color:#381b53;font:700 16px Outfit,sans-serif;margin:18px 0 8px}',
'#root .cf-gotas-stage p{line-height:1.6;font-size:13px;color:#675576}',
'#root .cf-gotas-summary{color:#452360;font-weight:800;margin:8px 0 16px}',
'#root .cf-gotas-methods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin:15px 0}',
'#root .cf-gotas-method{background:#fff;border:1.5px solid #d8c9e1;border-radius:14px;color:#361951;cursor:pointer;min-width:0;padding:15px;text-align:left}',
'#root .cf-gotas-method strong{display:block;font-size:15px;margin-bottom:5px}',
'#root .cf-gotas-method small{display:block;font-size:11px;line-height:1.4;color:#766384}',
'#root .cf-gotas-method:disabled{opacity:.66;background:#f8f6f9;cursor:not-allowed}',
'#root .cf-gotas-method.is-selected{background:#fff6da;border-color:#c9a336}',
'#root .cf-gotas-sms form{display:grid;gap:13px;margin-top:15px}',
'#root .cf-gotas-sms form>label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#48345a}',
'#root .cf-gotas-sms input:not([type=checkbox]){width:100%;box-sizing:border-box;min-width:0;min-height:45px;border:1px solid #d6c6df;border-radius:10px;background:#fff;color:#2c1b34;padding:12px;font-size:15px}',
'#root .cf-gotas-sms .cf-gotas-sms-consent{display:flex;align-items:flex-start;gap:10px;line-height:1.6;font-size:12px}',
'#root .cf-gotas-sms-consent input{width:18px;height:18px;flex:none;margin:3px 0 0}',
'#root .cf-gotas-submit{width:100%;background:#f5ca48;border:0;border-radius:12px;color:#31164b;cursor:pointer;font-size:14px;font-weight:800;padding:16px}',
'#root .cf-gotas-submit:disabled{opacity:.65;cursor:not-allowed}',
'#root .cf-gotas-status{font-size:12px;line-height:1.6;min-height:19px;color:#60376d}',
'#root .cf-zelle-official{background:#f9f5fb;border:1px solid #e7daee;border-radius:14px;padding:16px;margin-top:18px}',
'#root .cf-zelle-official .cf-zelle-line{display:flex;align-items:center;justify-content:space-between;gap:10px;overflow-wrap:anywhere}',
'#root .cf-zelle-official .cf-zelle-copy{background:#fff;border:1px solid #d5c6dc;border-radius:8px;color:#49235f;padding:6px 9px;font-weight:700;cursor:pointer}',
'#root .cf-zelle-official img,#root .cf-zelle-official .cf-zelle-qr{display:block;width:min(100%,240px);height:auto;aspect-ratio:1;object-fit:contain;border-radius:12px;margin:14px auto;background:#fff}',
'#root .cf-zelle-official .cf-zelle-open-link{display:block;text-align:center;color:#391751;font-size:13px;font-weight:800;text-decoration:underline;margin:12px 0}',
'#root .cf-zelle-official .cf-zelle-disclaimer{font-size:11px}',
'#root .cf-gotas-sms-toggle{display:block;width:100%;margin-top:20px;padding:15px 16px;text-align:center;border:1.5px solid #bca6cc;border-radius:12px;background:#fff;color:#472160;font-weight:800;font-size:13px;cursor:pointer}',
'#root .cf-gotas-sms-toggle:focus-visible{outline:3px solid #b18aca;outline-offset:2px}',
'#root .cf-gotas-sms-details{border-top:1px solid #e8dfea;margin-top:18px;padding-top:15px}',
'#root .cf-zelle-data-slot .cf-zelle-official{margin-top:12px}',
'#root .cf-zelle-unavailable{padding:18px;border:1px solid #e8dfea;border-radius:12px;background:#faf8fc;color:#665772;font-size:13px;line-height:1.6;margin:12px 0}',
'#root .cf-gotas-availability{padding:14px 16px;border:1px solid #e8dfea;border-radius:12px;background:#faf8fc;color:#604573;font-size:13px;line-height:1.6;margin:12px 0}',
'#root .cf-gotas-sms-toggle[hidden]{display:none!important}',
'@media(max-width:540px){#root .cf-gotas-methods{grid-template-columns:1fr}#root .donate-widget{padding:22px}#root .cf-zelle-official .cf-zelle-line{flex-direction:column;align-items:flex-start}}'
].join('\n');
document.head.appendChild(style);
function makeOfficialBox(z, target){
 const fullName=String(z.recipient_name||'').trim(),email=String(z.recipient_email||'').trim(),phone=String(z.recipient_phone||'').trim();
 if(!fullName||(!email&&!phone))return;
 const box=document.createElement('div');box.className='cf-zelle-official';
 const h5=document.createElement('h5');h5.textContent='Datos para tu transferencia Zelle';box.append(h5);
 function row(title,value,copy){
  if(!value)return;
  const paragraph=document.createElement('p');paragraph.className='cf-zelle-line';
  const span=document.createElement('span');const label=document.createElement('strong');label.textContent=title+': ';
  span.append(label,document.createTextNode(value));paragraph.append(span);
  if(copy){const button=document.createElement('button');button.className='cf-zelle-copy';button.type='button';button.textContent='Copiar';
    button.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);button.textContent='Copiado';}catch{button.textContent='Copia el dato manualmente';}});
    paragraph.append(button);}
  box.append(paragraph);
 }
 row('Beneficiario',fullName,false);row('Correo Zelle',email,true);row('Teléfono Zelle',phone,true);
 const qr=String(z.qr_url||'').trim();
 if(!appendOfficialQR(z,box)&&/^https:\/\/(?:media\.cubafeliz\.com|cubafeliz\.com)\//.test(qr)){
  const img=document.createElement('img');img.alt='Código QR oficial de Zelle';img.loading='lazy';img.src=qr;box.append(img);
 }
 const direct=String(z.qr_link||'').trim();
 if(/^https:\/\/enroll\.zellepay\.com\/qr-codes\/\?data=[A-Za-z0-9_+%=/.-]+$/.test(direct)){
  const a=document.createElement('a');a.href=direct;a.target='_blank';a.rel='noopener noreferrer';a.className='cf-zelle-open-link';a.textContent='Abrir enlace oficial de Zelle';box.append(a);
 }
 const reminder=document.createElement('p');reminder.className='cf-zelle-disclaimer';
 reminder.textContent='Antes de enviar el dinero, confirma en tu banco que el destinatario es el correcto. Solicitar un SMS no significa que la donación esté pagada.';
 box.append(reminder);target.append(box);
}
function parsePhone(raw){
 let digits=String(raw||'').replace(/[\s().-]/g,'');
 if(/^\d{10}$/.test(digits))digits='+1'+digits;
 return /^\+[1-9]\d{7,14}$/.test(digits)?digits:null;
}
function money(widget){
 const selected=widget.querySelector('[data-amount].selected');
 const raw=selected?.dataset.amount;
 const custom=widget.querySelector('#customDonation');
 const n=raw==='other'?Number(custom?.value):Number(raw);
 return Number.isFinite(n)&&n>=1&&n<=100000&&Math.abs(n*100-Math.round(n*100))<.00001?n:null;
}
function decorate(widget){
 if(widget.dataset.cfGotasSmsReady==='1')return;
 widget.dataset.cfGotasSmsReady='1';
 // Se retrasa un cuadro para que los listeners originales terminen de enlazarse.
 requestAnimationFrame(async()=>{
  if(!widget.isConnected)return;
  const old=widget.querySelector('#donateButton');
  if(!old)return;
  const action=old.cloneNode(true);old.replaceWith(action);
  const firstLabel=action.querySelector('span');
  if(firstLabel)firstLabel.textContent='Elegir forma de aportar';
  const notice=widget.querySelector('#donationNotice');
  if(notice){notice.textContent='';notice.hidden=true;}
  const stage=document.createElement('section');
  stage.className='cf-gotas-stage';stage.hidden=true;
  stage.innerHTML='<h4>¿Cómo quieres aportar?</h4>'
   +'<div class="cf-gotas-summary" aria-live="polite"></div>'
   +'<div class="cf-gotas-methods" role="group" aria-label="Opciones para aportar">'
   +'<button class="cf-gotas-method" data-gotas-method="zelle" type="button"><strong>Zelle</strong><small>Datos y código QR</small></button>'
   +'<button class="cf-gotas-method" data-gotas-method="stripe" type="button"><strong>Tarjeta de crédito o débito</strong><small>Pago seguro con Stripe</small></button></div>'
   +'<section class="cf-gotas-sms" hidden><h5>Datos para aportar con Zelle</h5>'
   +'<p>Desde una cuenta bancaria compatible con Zelle, utiliza los siguientes datos para enviar tu Gota. No necesitas solicitar un SMS.</p>'
   +'<div class="cf-zelle-data-slot"></div>'
   +'<button type="button" class="cf-gotas-sms-toggle" aria-expanded="false">Recibir estas instrucciones por SMS (opcional)</button>'
   +'<div class="cf-gotas-sms-details" hidden><h5>Recibe las instrucciones en tu celular</h5><p>Si lo prefieres, puedes solicitar un SMS con los datos del destinatario y el importe elegido.</p>'
   +'<form class="cf-gotas-sms-form"><label>Nombre completo<input type="text" name="full_name" autocomplete="name" placeholder="Nombre y apellido" maxlength="100" required></label>'
   +'<label>Tu celular para recibir el SMS<input type="tel" name="phone" autocomplete="tel" inputmode="tel" maxlength="25" placeholder="+1 754 000 0000" required></label>'
   +'<label>Correo electrónico (opcional)<input name="email" type="email" autocomplete="email" maxlength="150" placeholder="correo@ejemplo.com"></label>'
   +'<label class="cf-gotas-sms-consent"><input type="checkbox" name="sms_consent" required><span>Autorizo a Cuba Feliz a enviarme por SMS las instrucciones que solicito para este aporte. No acepto por ello mensajes promocionales.</span></label>'
   +'<button class="cf-gotas-submit" type="submit" disabled>Enviarme las instrucciones por SMS</button>'
   +'<p class="cf-gotas-status" role="status" aria-live="polite"></p></form></div></section>'
   +'<section class="cf-gotas-stripe" hidden><h5>Pago seguro con tarjeta</h5>'
   +'<p>Realiza tu aporte con tarjeta de forma segura.</p>'
   +'<button class="cf-gotas-submit" type="button" data-gotas-stripe-submit disabled>Continuar a Stripe</button>'
   +'<p class="cf-gotas-status" role="status" aria-live="polite"></p></section>';
  widget.insertBefore(stage,notice||null);
  const buttons=[...stage.querySelectorAll('[data-gotas-method]')];
  const zelleButton=stage.querySelector('[data-gotas-method=zelle]'),stripeButton=stage.querySelector('[data-gotas-method=stripe]');
  const zellePane=stage.querySelector('.cf-gotas-sms'),stripePane=stage.querySelector('.cf-gotas-stripe');
  // Datos oficiales aprobados por Cuba Feliz. Zelle permite una transferencia manual, no confirma su pago.
  let zelleConfig={...OFFICIAL_ZELLE},zelleEnabled=false,zelleDetailsReady=true,stripeEnabled=false,configError=false;
  try{
   const sections=await window.CFAPI.query('cf_sections','section_key=eq.gotas&status=eq.published&select=settings&limit=1');
   if(!widget.isConnected)return;
   const payments=sections?.[0]?.settings?.payment_methods||{};
   // Keep any backend-only flags, while the newly supplied public beneficiary and QR remain authoritative.
   zelleConfig={...(payments.zelle||{}),...OFFICIAL_ZELLE};
   zelleDetailsReady=true;
   zelleEnabled=payments.zelle?.sms_enabled===true&&typeof window.CF_ZELLE_SEND_INSTRUCTIONS==='function';
   // Stripe availability comes from a protected backend, not an editable public setting.
   stripeEnabled=false;
  }catch(err){configError=true;console.warn('Cuba Feliz: configuración de pagos no disponible',err);}
  // Stripe test mode works only on an explicitly enabled non-production preview.
  let stripeMode='unavailable';
  try{
   const stripeStatus=typeof window.CF_STRIPE_STATUS==='function'?await window.CF_STRIPE_STATUS():null;
   if(!widget.isConnected)return;
   stripeMode=stripeStatus?.mode||'unavailable';
   stripeEnabled=stripeStatus?.enabled===true&&typeof window.CF_STRIPE_CHECKOUT==='function';
  }catch{stripeEnabled=false;}
  // No ofrecer medios que todavía no tengan datos verificados ni un checkout real.
  zelleButton.disabled=!zelleDetailsReady;
  zelleButton.querySelector('small').textContent=zelleDetailsReady?'Datos y código QR':'No disponible';
  stripeButton.disabled=!stripeEnabled;
  stripeButton.querySelector('small').textContent=stripeEnabled?(stripeMode==='test'?'MODO PRUEBA · sin dinero real':'Pago seguro con Stripe'):'Pendiente de habilitación';
  const availability=document.createElement('p');
  availability.className='cf-gotas-availability';
  availability.setAttribute('role','status');
  if(configError&&!zelleDetailsReady)availability.textContent='No pudimos consultar los medios de aporte. Intenta actualizar la página. No se ha realizado ningún cargo.';
  else if(!zelleDetailsReady&&!stripeEnabled)availability.textContent='Los métodos de aporte todavía no están habilitados. Estamos preparando los datos oficiales de Zelle y el pago seguro con tarjeta. No se ha realizado ningún cargo.';
  else if(!zelleDetailsReady)availability.textContent='Los aportes por Zelle todavía no están disponibles. Puedes continuar con tarjeta.';
  else if(!stripeEnabled)availability.textContent='Puedes aportar mediante transferencia Zelle con los datos oficiales. El pago con tarjeta todavía no está habilitado. Ningún pago se confirma automáticamente.';
  else availability.hidden=true;
  if(stripeEnabled&&stripeMode==='test'){
   availability.hidden=false;
   availability.textContent='MODO DE PRUEBA: Stripe no cobrará dinero real. Solo se usan tarjetas de prueba.';
  }
  stage.querySelector('.cf-gotas-methods').insertAdjacentElement('afterend',availability);
  const bankSlot=zellePane.querySelector('.cf-zelle-data-slot');
  if(zelleDetailsReady)makeOfficialBox(zelleConfig,bankSlot);
  else {const msg=document.createElement('p');msg.className='cf-zelle-unavailable';msg.textContent='Los datos de transferencia por Zelle estarán disponibles próximamente.';bankSlot.append(msg);}
  const smsToggle=zellePane.querySelector('.cf-gotas-sms-toggle');
  const smsDetails=zellePane.querySelector('.cf-gotas-sms-details');
  smsToggle.hidden=!zelleEnabled;
  smsToggle.addEventListener('click',()=>{if(!zelleEnabled)return;const opening=smsDetails.hidden;smsDetails.hidden=!opening;smsToggle.setAttribute('aria-expanded',String(opening));});
  formSubmitDisabledUntilReady();
  function formSubmitDisabledUntilReady(){
   const zelleSubmit=stage.querySelector('.cf-gotas-sms-form button[type=submit]');
   const stripeSubmit=stage.querySelector('[data-gotas-stripe-submit]');
   if(zelleSubmit)zelleSubmit.disabled=!zelleEnabled;
   if(stripeSubmit)stripeSubmit.disabled=!stripeEnabled;
  }
  function clear(){
   stage.hidden=true;zellePane.hidden=true;stripePane.hidden=true;smsDetails.hidden=true;smsToggle.setAttribute('aria-expanded','false');
   for(const b of buttons){b.classList.remove('is-selected');b.setAttribute('aria-pressed','false');}
  }
  for(const choice of widget.querySelectorAll('[data-amount]'))choice.addEventListener('click',clear);
  widget.querySelector('#customDonation')?.addEventListener('input',clear);
  action.addEventListener('click',()=>{
   const n=money(widget);
   if(n===null){if(notice){notice.hidden=false;notice.textContent='Selecciona un aporte válido de mínimo $1 USD, con hasta dos decimales.';}return;}
   stage.hidden=false;
   stage.querySelector('.cf-gotas-summary').textContent='Tu Gota: $'+n.toFixed(2)+' USD';
   if(notice){notice.textContent='';notice.hidden=true;}
  });
  for(const button of buttons)button.addEventListener('click',()=>{
   if(button.disabled)return;
   for(const b of buttons){b.classList.toggle('is-selected',b===button);b.setAttribute('aria-pressed',String(b===button));}
   zellePane.hidden=button!==zelleButton;stripePane.hidden=button!==stripeButton;
  });
  const form=stage.querySelector('form');
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   const result=form.querySelector('.cf-gotas-status'),fd=new FormData(form);
   const amount=money(widget),phone=parsePhone(fd.get('phone')),name=String(fd.get('full_name')||'').trim();
   const email=String(fd.get('email')||'').trim();
   if(!zelleEnabled||typeof window.CF_ZELLE_SEND_INSTRUCTIONS!=='function')return;
   if(amount===null){result.textContent='Revisa el monto de tu Gota.';return;}
   if(name.length<2){result.textContent='Escribe tu nombre completo.';return;}
   if(!phone){result.textContent='Introduce un celular válido con código de país, como +1 754 000 0000.';return;}
   if(fd.get('sms_consent')!=='on'){result.textContent='Para recibir las instrucciones debes autorizar este SMS.';return;}
   const payload={source:'cuba-feliz-web',purpose:'zelle_donation_instructions',method:'zelle',
    amount_usd:amount,currency:'USD',full_name:name,phone_e164:phone,email:email,
    sms_consent:true,sms_consent_at:new Date().toISOString(),
    sms_consent_text:'Autorizo a Cuba Feliz a enviarme por SMS las instrucciones que solicito para este aporte. No acepto por ello mensajes promocionales.',
    donation_status:'instructions_requested'};
   const submit=form.querySelector('button[type=submit]');
   submit.disabled=true;result.textContent='Enviando solicitud...';
   try{
    const resp=await window.CF_ZELLE_SEND_INSTRUCTIONS(payload);
    result.textContent=resp?.ok===true?'Recibimos tu solicitud. Revisa tu teléfono para recibir las instrucciones.':'No pudimos confirmar el envío del SMS. Inténtalo de nuevo.';
   }catch{result.textContent='No pudimos confirmar el envío del SMS. Inténtalo de nuevo.'}
   finally{submit.disabled=false;}
  });
  stage.querySelector('[data-gotas-stripe-submit]').addEventListener('click',async()=>{
   const result=stripePane.querySelector('.cf-gotas-status'),amount=money(widget);
   if(!stripeEnabled||typeof window.CF_STRIPE_CHECKOUT!=='function')return;
   if(amount===null){result.textContent='Selecciona un monto válido.';return;}
   const submit=stripePane.querySelector('[data-gotas-stripe-submit]');
   submit.disabled=true;result.textContent='Abriendo Stripe Checkout...';
   try{await window.CF_STRIPE_CHECKOUT({source:'cuba-feliz-web',purpose:'gota_de_felicidad',amount_usd:amount,currency:'USD'});}
   catch(err){result.textContent=String(err?.message||'No pudimos iniciar el pago con tarjeta.');submit.disabled=false;}
  });
 });
}
let pending=false;
const observer=new MutationObserver(()=>{
 if(pending)return;
 pending=true;
 queueMicrotask(()=>{pending=false;const widget=root.querySelector('.donate-widget');if(widget)decorate(widget);});
});
observer.observe(root,{childList:true,subtree:false});
const initial=root.querySelector('.donate-widget');if(initial)decorate(initial);
})();