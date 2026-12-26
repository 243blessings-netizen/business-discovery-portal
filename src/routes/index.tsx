import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { Wordmark } from "@/components/Wordmark";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pocketbook — your weekly budget in kwacha" },
      {
        name: "description",
        content:
          "A private zero-based weekly budget and cash-flow tracker in Malawian kwacha, with a Sunday review.",
      },
      { property: "og:title", content: "Pocketbook — your weekly budget in kwacha" },
      {
        property: "og:description",
        content: "A private zero-based weekly budget and cash-flow tracker in Malawian kwacha.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  return (
    <main className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Wordmark />
        <Button asChild variant="ghost" size="sm">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 pb-16">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Zero-based weekly budget · MWK
        </p>
        <h1 className="mt-4 font-display text-5xl font-bold leading-[1.05] tracking-tight text-balance sm:text-6xl">
          Give every kwacha a job.
        </h1>
        <p className="mt-5 max-w-md text-lg text-muted-foreground">
          Five pots, weekly lines with their own buffers, a payday sweep and a Sunday review — for
          your eyes only.
        </p>

        <div className="mt-8">
          <Button asChild size="lg" className="h-12 px-8 text-base shadow-soft">
            <Link to="/auth">Open my Pocketbook</Link>
          </Button>
        </div>

        <div className="mt-12 rounded-2xl bg-primary p-6 text-primary-foreground shadow-soft">
          <p className="text-sm opacity-80">Safe-to-Spend this week</p>
          <p className="mt-1 font-display text-4xl font-semibold">MK 42,500.00</p>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-primary-foreground/20 pt-4 text-sm">
            <div>
              <p className="opacity-75">Checking</p>
              <p className="mt-0.5 font-semibold">MK 92,500.00</p>
            </div>
            <div>
              <p className="opacity-75">End-of-week target</p>
              <p className="mt-0.5 font-semibold">MK 50,000.00</p>
            </div>
          </div>
          <p className="mt-4 text-xs opacity-70">Example only</p>
        </div>
      </section>
    </main>
  );
}
