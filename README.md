# Bench Supply

A sample mobile repair parts storefront with Supabase catalog data and a browser-local cart.

Run from the repository root with `python3 -m http.server 3000 --directory public`. Vercel publishes the same directory using `vercel.json`. There is no build step or package installation.

The Supabase schema and sample seed are in `supabase/catalog.sql`. The public catalog is read-only and row level security exposes active items. To deploy against a separate Supabase project, run the SQL once and update the project URL and publishable key in `public/catalog.js`. Never place a service role key in that file.

Prices, stock, and compatibility are example data. The cart persists in local storage. Orders, payments, and customer accounts are outside this initial storefront.
