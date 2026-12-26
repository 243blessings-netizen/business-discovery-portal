COMMENT ON TABLE public.transactions IS 'DEPRECATED: replaced by expenses and wallet_moves';

ALTER TABLE public.profiles
  ADD COLUMN setup_done boolean NOT NULL DEFAULT false,
  ADD COLUMN checking_target numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN fuel_price numeric(14,2) NOT NULL DEFAULT 5863,
  ADD COLUMN fuel_topup_litres numeric(10,2) NOT NULL DEFAULT 100,
  ADD COLUMN fuel_weekly_drive numeric(14,2) NOT NULL DEFAULT 62500,
  ADD COLUMN fuel_cashout numeric(14,2) NOT NULL DEFAULT 200000,
  ADD COLUMN tuition_monthly numeric(14,2) NOT NULL DEFAULT 140000,
  ADD COLUMN savings_monthly numeric(14,2) NOT NULL DEFAULT 100000,
  ADD COLUMN payday_day integer NOT NULL DEFAULT 24 CHECK (payday_day BETWEEN 1 AND 28),
  ADD COLUMN open_checking numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN open_fuel numeric(14,2) NOT NULL DEFAULT 350000,
  ADD COLUMN open_emergency numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN open_tuition numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN open_savings numeric(14,2) NOT NULL DEFAULT 0;

CREATE TABLE public.line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  bucket text NOT NULL CHECK (bucket IN ('responsibility', 'lifestyle', 'wealth')),
  name text NOT NULL,
  base_weekly numeric(14,2) NOT NULL DEFAULT 0 CHECK (base_weekly >= 0),
  contingency_weekly numeric(14,2) NOT NULL DEFAULT 0 CHECK (contingency_weekly >= 0),
  sort integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX line_items_user_idx ON public.line_items (user_id, bucket, sort);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.line_items TO authenticated;
GRANT ALL ON public.line_items TO service_role;
ALTER TABLE public.line_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read line items" ON public.line_items FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add line items" ON public.line_items FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners update line items" ON public.line_items FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete line items" ON public.line_items FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  line_item_id uuid NOT NULL REFERENCES public.line_items(id) ON DELETE RESTRICT,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expenses_user_date_idx ON public.expenses (user_id, occurred_on DESC, id DESC);
CREATE INDEX expenses_line_item_idx ON public.expenses (line_item_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read expenses" ON public.expenses FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add expenses" ON public.expenses FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND line_item_id IN (SELECT id FROM public.line_items WHERE user_id = (select auth.uid())));
CREATE POLICY "Owners update expenses" ON public.expenses FOR UPDATE TO authenticated USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()) AND line_item_id IN (SELECT id FROM public.line_items WHERE user_id = (select auth.uid())));
CREATE POLICY "Owners delete expenses" ON public.expenses FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.wallet_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  wallet text NOT NULL CHECK (wallet IN ('checking', 'fuel', 'emergency', 'tuition', 'savings')),
  amount numeric(14,2) NOT NULL CHECK (amount <> 0),
  kind text NOT NULL CHECK (kind IN ('salary', 'fuel_cashout', 'tuition', 'savings', 'emergency_sweep', 'fuel_topup', 'fuel_drive', 'adjust')),
  note text NOT NULL DEFAULT '',
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_moves_user_date_idx ON public.wallet_moves (user_id, occurred_on DESC, id DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wallet_moves TO authenticated;
GRANT ALL ON public.wallet_moves TO service_role;
ALTER TABLE public.wallet_moves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read wallet moves" ON public.wallet_moves FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add wallet moves" ON public.wallet_moves FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners update wallet moves" ON public.wallet_moves FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete wallet moves" ON public.wallet_moves FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.ensure_setup()
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  INSERT INTO public.profiles (id) VALUES (uid) ON CONFLICT (id) DO NOTHING;
  UPDATE public.profiles SET setup_done = true WHERE id = uid AND NOT setup_done;
  IF FOUND THEN
    INSERT INTO public.line_items (user_id, bucket, name, base_weekly, contingency_weekly, sort) VALUES
      (uid, 'responsibility', 'Rent', 0, 0, 1),
      (uid, 'responsibility', 'Bulk Food', 0, 0, 2),
      (uid, 'responsibility', 'ESCOM/Water', 0, 0, 3),
      (uid, 'responsibility', 'Fresh Market', 17500, 2500, 4),
      (uid, 'responsibility', 'Data/Subs', 0, 0, 5),
      (uid, 'responsibility', 'UNIMA Tech Fees', 0, 0, 6),
      (uid, 'lifestyle', 'Weekend Pre-Drinks', 0, 0, 1),
      (uid, 'lifestyle', 'Bar/Club Rounds', 0, 0, 2),
      (uid, 'lifestyle', 'Personal/Grooming', 0, 0, 3),
      (uid, 'lifestyle', 'Special Events/Anniversary', 0, 0, 4);
  END IF;
END;
$$;

CREATE FUNCTION public.wallet_balances(as_of date)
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
    - CASE WHEN w.wallet = 'checking'
        THEN COALESCE((SELECT SUM(e.amount) FROM public.expenses e
                       WHERE e.user_id = p.id AND e.occurred_on <= as_of), 0)
        ELSE 0 END
  FROM public.profiles p
  CROSS JOIN (VALUES ('checking'), ('fuel'), ('emergency'), ('tuition'), ('savings')) AS w(wallet)
  WHERE p.id = (select auth.uid());
$$;

CREATE FUNCTION public.week_line_spend(week_start date)
RETURNS TABLE (line_item_id uuid, bucket text, name text, spent numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT e.line_item_id, l.bucket, l.name, SUM(e.amount)
  FROM public.expenses e
  JOIN public.line_items l ON l.id = e.line_item_id
  WHERE e.user_id = (select auth.uid())
    AND e.occurred_on >= week_start
    AND e.occurred_on < week_start + 7
  GROUP BY e.line_item_id, l.bucket, l.name;
$$;

CREATE FUNCTION public.week_transfers(week_start date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(m.amount), 0)
  FROM public.wallet_moves m
  WHERE m.user_id = (select auth.uid())
    AND m.wallet IN ('tuition', 'savings')
    AND m.kind IN ('tuition', 'savings')
    AND m.occurred_on >= week_start
    AND m.occurred_on < week_start + 7;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_setup() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.wallet_balances(date) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.week_line_spend(date) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.week_transfers(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_setup() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_balances(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.week_line_spend(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.week_transfers(date) TO authenticated, service_role;