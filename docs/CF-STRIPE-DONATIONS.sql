-- Cuba Feliz: SQL PARA REVISAR Y EJECUTAR EN EL PROYECTO CORRECTO.
-- Ref obligatorio: fjhululvenojnvhickln
-- No ejecutar en otra organización Supabase.
-- Event records are inserted only by the signature-verified server-side webhook.
CREATE TABLE IF NOT EXISTS public.cf_stripe_donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_session_id text NOT NULL UNIQUE,
  stripe_payment_intent_id text,
  amount_usd numeric(12,2) NOT NULL CHECK (amount_usd >= 1 AND amount_usd <= 100000),
  currency text NOT NULL DEFAULT 'usd' CHECK (currency = 'usd'),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid')),
  is_test boolean NOT NULL,
  donor_email text,
  stripe_event_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cf_stripe_donations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cf_stripe_donations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cf_stripe_donations TO service_role;
CREATE INDEX IF NOT EXISTS cf_stripe_donations_created_at_idx
  ON public.cf_stripe_donations (created_at DESC);
-- One row per Stripe checkout session; repeated signed events merge the same row.
-- Do not add anonymous SELECT/INSERT RLS policies to this table.
