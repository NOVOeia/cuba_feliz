# Cuba Feliz - Stripe Checkout: preparado, bloqueado hasta autorizacion

## Estado al 30 de noviembre de 2026

- Zelle sigue disponible como transferencia manual. No se modifica.
- Los botones $11, $22, $33 y "Otro valor" sirven para Stripe; la cantidad elegida se valida de nuevo en el servidor en USD, minimo $1 y maximo $100000, hasta dos decimales.
- Pagos reales: DESACTIVADOS hasta completar la verificacion de Stripe, aprobar el inicio de produccion, configurar las credenciales privadas y comprobar el webhook.
- Checkout: Netlify Function en `/.netlify/functions/cf-stripe-checkout`. GET informa disponibilidad; POST genera una sesion de Stripe.
- Validacion de pagos: `/.netlify/functions/cf-stripe-webhook`, firma HMAC obligatoria y registro idempotente en la base de datos.
- Pagina de retorno: `/stripe-resultado.html`. El retorno no prueba que se haya pagado.

## Configuracion privada (Netlify > Site configuration > Environment variables)

**No pegar llaves privadas en HTML, repositorios ni chats.**

| Variable | Valor | Entorno |
|---|---|---|
| `STRIPE_SECRET_KEY_TEST` | Clave secreta sk_test_ de CLUB LUZ INC | solo Deploy previews / rama de pruebas |
| `STRIPE_WEBHOOK_SECRET_TEST` | Firma whsec_ del webhook de prueba | solo previews |
| `CF_STRIPE_TEST_ENABLED` | true para pruebas | previews |
| `STRIPE_SECRET_KEY_LIVE` | Clave secreta sk_live_ de la cuenta aprobada | production, cuando este aprobada |
| `STRIPE_WEBHOOK_SECRET_LIVE` | Firma whsec_ del endpoint live | production, cuando este aprobada |
| `CF_STRIPE_LIVE_ENABLED` | false hasta lanzamiento; cambiar a true solo tras verificar la cuenta y los flujos | production |
| `SUPABASE_URL` | URL del proyecto Supabase CUBA-FELIZ | funciones Netlify |
| `SUPABASE_SERVICE_ROLE_KEY` | Credencial privada de servidor, solo en Netlify Functions | funciones Netlify |

Netlify define `CONTEXT` para separar 'production', 'deploy-preview', 'branch-deploy', 'dev'.
El checkout de prueba solo se habilita en contextos de pruebas y con `sk_test_` mas `CF_STRIPE_TEST_ENABLED=true`.
En producción, únicamente se activa con `sk_live_` y `CF_STRIPE_LIVE_ENABLED=true`.
Sin estas condiciones, el botón de tarjeta permanece deshabilitado; Zelle no se altera.

## Configurar Stripe

1. Revisar en [Stripe Dashboard](https://dashboard.stripe.com/) el aviso de verificación y la capacidad de cobrar y recibir transferencias. Enviar cualquier documento requerido por Stripe, sin eludir la revisión.
2. En test mode, obtener clave de test. NO es necesario inventar productos o Payment Links: Checkout crea una sesion de precio dinamico para cada importe.
3. Configurar en Stripe un destino de eventos de prueba apuntando a una URL de preview `https://<PREVIEW_HOST>/.netlify/functions/cf-stripe-webhook`. Eventos: `checkout.session.completed` y `checkout.session.async_payment_succeeded`. Guardar el `whsec_` de prueba en Netlify; probar su entrega.
4. Crear tabla de registro de donaciones en el Supabase correcto (SQL mas abajo). Verificar permisos de `service_role` y RLS; no abrir lectura/escritura anonima.
5. Probar en preview montos 11, 22, 33 y personalizado, pago exitoso, cancelado, rechazado y reintento. Confirmar que un evento duplicado no registra dos aportes. No usar tarjetas reales en modo test.
6. **Después de la aprobación de Stripe:** crear destino live dirigido al dominio cubafeliz.com, guardar `sk_live_` y `whsec_` de live, comprobar `charges_enabled` / `payouts_enabled` cuando corresponda y realizar una prueba supervisada de bajo importe. Activar `CF_STRIPE_LIVE_ENABLED=true` tras aprobar el inicio y realizar nuevo deploy.
7. Confirmar que el nombre comercial, el recibo y el descriptor bancario sean consistentes con CLUB LUZ INC y Cuba Feliz. No prometer deducciones fiscales si no están documentadas.

Nota: actualmente no se ha confirmado acceso del asistente a la cuenta Stripe ni al Supabase CUBA-FELIZ. Que el codigo exista en GitHub NO es prueba de que Netlify haya desplegado las Functions ni de que el checkout este conectado.

## SQL para crear el registro (en proyecto CUBA-FELIZ, al recuperar acceso)

**Ejecutar solo en el proyecto correcto.** Este script es idempotente para tabla nueva. Revisar con el administrador antes de aplicarlo.

```sql
create table if not exists public.cf_stripe_donations (
 id uuid primary key default gen_random_uuid(),
 stripe_session_id text unique not null,
 stripe_payment_intent_id text,
 amount_usd numeric(12,2) not null check (amount_usd >= 1),
 currency text not null default 'usd' check (currency = 'usd'),
 status text not null default 'paid' check (status in ('paid')),
 is_test boolean not null,
 donor_email text,
 stripe_event_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.cf_stripe_donations enable row level security;
revoke all on public.cf_stripe_donations from anon, authenticated;
grant select,insert,update on public.cf_stripe_donations to service_role;
```

No hay políticas para anon o authenticated. El backend usa la llave privada de servidor, nunca el navegador.

## Estado del despliegue

- Backend y frontend pueden estar ya en main, pero la configuración de prueba debe hacerse en la rama o Deploy Preview de Netlify.
- Si Netlify no detecta las Functions de `netlify/functions`, revisar el directorio de Functions y el deploy log en Netlify.
- Probar `GET /.netlify/functions/cf-stripe-checkout`:
  - Sin claves y sin activación => `{"enabled":false,"mode":"unavailable","currency":"USD"}`
  - En preview, con test bien configurado => `{"enabled":true,"mode":"test","currency":"USD"}`
  - En production, habilitado tras aprobación => `{"enabled":true,"mode":"live","currency":"USD"}`

## Seguridad de webhooks

Verifica el encabezado Stripe-Signature sobre el cuerpo exacto, tolerancia de 5 minutos y firma HMAC-SHA256. Solo registra eventos pagados con metadata `purpose=gota_de_felicidad`. Si falla la escritura, responde 503 para que Stripe vuelva a enviar el evento. La llave service_role jamás sale en respuestas al cliente.

Previo al lanzamiento conviene implementar además un limitador de solicitudes distribuido en la función de creación de sesión; el control de origen y la validación de importe ya están incluidos.
