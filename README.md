# Cioffi's Store Operations

Standalone Next.js app for the store's Order Request and Inventory Cycle workflows. It intentionally lives at **`/store-ops`**; the deployment root returns 404 so it remains free for future products.

## Set up a separate Supabase project

1. Create a new Supabase project—do not reuse CLM's.
2. Run the files in `supabase/migrations/` in its SQL editor, in filename order. Optionally run `supabase/seed_products.sql` afterwards to load the sample product list.
3. Copy `.env.example` to `.env.local` and add that project’s URL and anonymous key.
4. Create a separate Vercel project with `store-operations` as its Root Directory and add the same two environment variables, plus `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

## Set up users and roles

There are two roles. **Staff** can use everything except the expiry dashboard, deleting products and user management. **Admins** can also open the expiry dashboard, delete products, and open the **Users** page to add people and change roles.

1. Run `supabase/migrations/202612140001_create_profiles_and_roles.sql` in the Supabase SQL editor, unless you already ran it with the other migrations above. Everyone who already has a login becomes staff.
2. Make the first admin by running this in the SQL editor with their username. If they log in with a full email address, use that instead:

   ```sql
   update public.profiles set role = 'admin' where username = 'their-username';
   ```

3. Copy the project's **service role** key from Supabase and add it as `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` and in Vercel, then redeploy. It gives full access to the database, so never commit it or add a `NEXT_PUBLIC_` prefix.

After that, admins add users from the app, with either an email address or a plain username. Accounts added in the Supabase dashboard still work and start as staff.

## Record what happens to expiring stock

Run `supabase/migrations/202612140003_create_stock_updates.sql` after the roles migration. It lets staff and admins press **Update** on expired or expiring products to record how many are left, how many were thrown out or used by Cucina/Catering, and whether the rest are on clearance. Anything else missing counts as sold. Edits keep the original numbers in the `stock_updates` table.

## Protect the login with Cloudflare Turnstile

1. In Cloudflare, open the existing **CLM Authentication** Turnstile widget and add the Store Operations production hostname to its allowed hostnames. You may reuse its site key for this app after that hostname is added.
2. In this Store Operations Supabase project's **Authentication → Attack Protection** page, enable CAPTCHA protection, select **Turnstile by Cloudflare**, paste the widget's **secret key**, and save.
3. In the Store Operations Vercel project, add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` with the widget's **site key**, then redeploy.

The site key is safe to expose in the browser. Keep the secret key only in Supabase; do not put it in Vercel or source control.

Until then, the UI runs in clearly-marked browser demo mode so the dashboard and visual data flow can be reviewed.
