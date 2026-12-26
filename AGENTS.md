<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Signed-in pages live under `src/routes/_authenticated/` and read/write Lovable Cloud directly from the browser under owner-only row rules; why: the session is browser-only and every table is owner-scoped.
- Budget rules (base/buffer spill, payday sweep, review status, week and payday dates) are pure functions in `src/lib/budget.ts`, money formatting/parsing in `src/lib/money.ts`, both tested in `src/test/`; why: one tested place per rule.
- Balances and weekly totals come from the database functions `wallet_balances`, `week_line_spend`, `week_transfers`, never summed from loaded rows; why: row lists are capped.
- Per-user settings and starting balances are columns on `profiles`; first-run rows are created by the `ensure_setup` database function called from the sign-in gate, not by a signup trigger; why: a failing trigger would block sign-up.
