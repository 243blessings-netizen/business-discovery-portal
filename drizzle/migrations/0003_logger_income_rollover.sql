ALTER TABLE public.expenses
  ADD COLUMN wallet text NOT NULL DEFAULT 'checking' CHECK (wallet IN ('checking', 'fuel', 'emergency'));

ALTER TABLE public.wallet_moves DROP CONSTRAINT wallet_moves_kind_check;
ALTER TABLE public.wallet_moves ADD CONSTRAINT wallet_moves_kind_check
  CHECK (kind IN ('salary', 'fuel_cashout', 'tuition', 'savings', 'emergency_sweep', 'fuel_topup', 'fuel_drive', 'adjust', 'income', 'rollover'));
CREATE INDEX wallet_moves_batch_idx ON public.wallet_moves (batch_id) WHERE batch_id IS NOT NULL;

CREATE TABLE public.week_closes (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  week_start date NOT NULL,
  action text NOT NULL CHECK (action IN ('emergency', 'buffer')),
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  batch_id uuid,
  closed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.week_closes TO authenticated;
GRANT ALL ON public.week_closes TO service_role;
ALTER TABLE public.week_closes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read week closes" ON public.week_closes FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add week closes" ON public.week_closes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners update week closes" ON public.week_closes FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete week closes" ON public.week_closes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.wallet_balances(as_of date)
RETURNS TABLE (wallet text, balance numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT w.wallet,
    (CASE w.wallet
      WHEN 'checking' THEN p.open_checking
      WHEN 'fuel' THEN p.open_fuel
      WHEN 'emergency' THEN p.open_emergency
      WHEN 'tuition' THEN p.open_tuition
      ELSE p.open_savings
    END)
    + COALESCE((SELECT SUM(m.amount) FROM public.wallet_moves m
                WHERE m.user_id = p.id AND m.wallet = w.wallet AND m.occurred_on <= as_of), 0)
    - COALESCE((SELECT SUM(e.amount) FROM public.expenses e
                WHERE e.user_id = p.id AND e.wallet = w.wallet AND e.occurred_on <= as_of), 0)
  FROM public.profiles p
  CROSS JOIN (VALUES ('checking'), ('fuel'), ('emergency'), ('tuition'), ('savings')) AS w(wallet)
  WHERE p.id = (select auth.uid());
$$;

CREATE FUNCTION public.close_week(p_week_start date, p_amount numeric, p_action text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  b uuid := gen_random_uuid();
  sweeps boolean := p_action = 'emergency' AND p_amount > 0;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF p_amount IS NULL OR p_amount < 0 OR p_action NOT IN ('emergency', 'buffer')
     OR EXTRACT(ISODOW FROM p_week_start) <> 1 THEN
    RAISE EXCEPTION 'Invalid week close';
  END IF;
  INSERT INTO public.week_closes (user_id, week_start, action, amount, batch_id)
  VALUES (uid, p_week_start, p_action, p_amount, CASE WHEN sweeps THEN b END);
  IF sweeps THEN
    INSERT INTO public.wallet_moves (user_id, wallet, amount, kind, note, occurred_on, batch_id) VALUES
      (uid, 'checking', -p_amount, 'rollover', 'Week rollover', p_week_start + 6, b),
      (uid, 'emergency', p_amount, 'rollover', 'Week rollover', p_week_start + 6, b);
  END IF;
END;
$$;

CREATE FUNCTION public.reopen_week(p_week_start date)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  b uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  DELETE FROM public.week_closes WHERE user_id = uid AND week_start = p_week_start RETURNING batch_id INTO b;
  IF b IS NOT NULL THEN
    DELETE FROM public.wallet_moves WHERE user_id = uid AND batch_id = b AND kind = 'rollover';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.close_week(date, numeric, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.reopen_week(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.close_week(date, numeric, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reopen_week(date) TO authenticated, service_role;