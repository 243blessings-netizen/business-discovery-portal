CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  category text NOT NULL DEFAULT 'Other',
  note text NOT NULL DEFAULT '',
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX transactions_user_date_idx ON public.transactions (user_id, occurred_on DESC, id DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their transactions" ON public.transactions
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their transactions" ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners update their transactions" ON public.transactions
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their transactions" ON public.transactions
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE VIEW public.monthly_totals WITH (security_invoker = true) AS
SELECT
  user_id,
  date_trunc('month', occurred_on)::date AS month,
  COALESCE(SUM(amount) FILTER (WHERE kind = 'income'), 0)::numeric(16,2) AS income,
  COALESCE(SUM(amount) FILTER (WHERE kind = 'expense'), 0)::numeric(16,2) AS expenses
FROM public.transactions
GROUP BY user_id, date_trunc('month', occurred_on);

GRANT SELECT ON public.monthly_totals TO authenticated;
GRANT ALL ON public.monthly_totals TO service_role;