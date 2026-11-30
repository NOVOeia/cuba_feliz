# Cuba Feliz: integración Stripe Checkout + Supabase

Actualización: 2026-11-30. La cuenta Stripe confirmada es CLUB LUZ INC (US nonprofit) y actualmente tiene `charges_enabled=false`, `payouts_enabled=false`. Los cobros reales están BLOQUEADOS por Stripe. No activar pagos en modo live hasta que Stripe autorice la cuenta.

## Implementado en GitHub

- Formulario de Gotas de Felicidad (11, 22, 33, otro USD) sin modificar Zelle.
- Adaptador navegador: `cf-stripe-bridge-20261130.js`; usa exclusivamente el endpoint Supabase `https://fjhululvenojnvhickln.supabase.co/functions/v1/cf-stripe-checkout`.
- Checkout protegido: `supabase/functions/cf-stripe-checkout/index.ts`; devuelve GET con `enabled` y `mode`, y genera una sesión Stripe Checkout en POST solo si el modo está expresamente habilitado. Nunca recibe tarjeta ni almacena una clave privada en frontend.
- Webhook: `supabase/functions/cf-stripe-webhook/index.ts`; compara firma sobre el cuerpo original con HMAC-SHA256 y tolerancia de 5 min. Solo procesa sesiones pagadas y firma válida.
- Registro RLS privado: `docs/CF-STRIPE-DONATIONS.sql`. Una fila por Stripe Checkout session (idempotente).
- Retorno web: `stripe-resultado.html` sin afirmar pago verificado al volver.
- Configuración de funciones en `supabase/config.toml`.

Los archivos antiguos `netlify/functions/cf-stripe-*.mjs` fueron prototipos anteriores y ya **no se usan desde el navegador**. No activar sus variables ni endpoints. La plataforma principal del sitio y la de los medios R2 son asuntos independientes; este flujo de Stripe se sirve desde Supabase.

## Pendientes en el proyecto Supabase correcto

Conectar desde ChatGPT la cuenta Supabase que contiene **fjhululvenojnvhickln (CUBA-FELIZ)**, o realizar los pasos siguientes desde Supabase Dashboard. Actualmente la conexión accesible en ChatGPT corresponde a un proyecto diferente; por eso **no hemos podido desplegar ni crear tablas en CUBA-FELIZ**.

1. En SQL Editor del proyecto correcto ejecutar `docs/CF-STRIPE-DONATIONS.sql` tras revisarlo.
2. En Edge Functions > Secrets configurar en Supabase, directamente y nunca por chat:
   - `STRIPE_SECRET_KEY_TEST`: clave sk_test_ de CLUB LUZ INC;
   - `STRIPE_WEBHOOK_SECRET_TEST`: secreto whsec_ del webhook de **prueba**;
   - `CF_STRIPE_MODE=test`;
   - `CF_STRIPE_TEST_ENABLED=true`;
   - `CF_STRIPE_LIVE_ENABLED=false` (mantener apagado);
   - `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` deben existir como secretos de servidor del proyecto, nunca expuestos a la web.
3. Desplegar las Edge Functions `cf-stripe-checkout` y `cf-stripe-webhook` con `verify_jwt=false` según `supabase/config.toml`. El checkout valida Origin, los montos y los flags de activación; el webhook verifica la firma Stripe.
4. En el modo **Test** de Stripe, registrar webhook hacia:
   `https://fjhululvenojnvhickln.supabase.co/functions/v1/cf-stripe-webhook`
   Eventos: `checkout.session.completed` y `checkout.session.async_payment_succeeded`. Copiar el secreto whsec_ de *test* a Supabase.
5. Comprobar `GET https://fjhululvenojnvhickln.supabase.co/functions/v1/cf-stripe-checkout`; debe devolver modo `test` con `enabled:true` solo al completar secretos y despliegue.
6. Probar montos $11, $22, $33 y personalizado, tarjeta de prueba aprobada/denegada, cancelar, y reintentos de webhook. Revisar los registros `cf_stripe_donations` y verificar `is_test=true`.
7. Antes de live, implementar limitación de solicitudes distribuida, supervisión y comprobación de capacidades de cuenta. Solo activar live tras revisión de cumplimiento y aprobación de Stripe, con claves y webhook live separados y una prueba controlada.

## Protecciones

- Stripe en modo de prueba no transfiere dinero real, pero el sitio debe indicarlo con claridad.
- La clave sk_test_ y la firma whsec_ no deben enviarse al chat ni almacenarse en GitHub.
- El acceso a la cuenta Stripe en ChatGPT es independiente de los secretos de aplicación.
- No se debe marcar una contribución pagada por el retorno al sitio ni por una solicitud Zelle; solo el webhook firmado puede generar el registro de pago.
- Los endpoints no deben activarse en live sin revisión de seguridad y hasta que `charges_enabled` pase a true y Stripe autorice ese uso.
