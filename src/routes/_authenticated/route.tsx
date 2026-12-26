import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { CalendarCheck, Home, Plus, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import { ExpenseDialog } from "@/components/ExpenseDialog";
import { supabase } from "@/integrations/supabase/client";
import { lineItemsQuery, setupQuery } from "@/lib/budget-queries";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    await context.queryClient.ensureQueryData(setupQuery());
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(lineItemsQuery()),
  component: AuthenticatedLayout,
});

const tab =
  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground [&.active]:font-bold [&.active]:text-foreground";

function AuthenticatedLayout() {
  const { data: lineItems } = useSuspenseQuery(lineItemsQuery());
  const [logOpen, setLogOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background pb-24">
      <Outlet />

      <button
        type="button"
        onClick={() => setLogOpen(true)}
        aria-label="Log expense"
        className="fixed right-5 bottom-20 z-40 flex size-14 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-soft transition-transform focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden active:scale-95"
      >
        <Plus className="size-7" />
      </button>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-foreground bg-background"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-3">
          <Link to="/dashboard" className={tab}>
            <Home className="size-5" />
            Week
          </Link>
          <Link to="/review" className={tab}>
            <CalendarCheck className="size-5" />
            Sunday Review
          </Link>
          <Link to="/plan" className={tab}>
            <SlidersHorizontal className="size-5" />
            Plan
          </Link>
        </div>
      </nav>

      <ExpenseDialog open={logOpen} onOpenChange={setLogOpen} lineItems={lineItems} />
    </div>
  );
}
