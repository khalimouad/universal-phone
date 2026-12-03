# Universal Mobile

A sample wholesale storefront for phones, accessories, and repair parts with a Supabase catalog, customer accounts, quote requests, and a browser-local cart.

Run `vercel dev` from the repository root to exercise the storefront routes. Vercel serves `public` and rewrites storefront routes using `vercel.json`. For a homepage-only preview, run `python3 -m http.server 3000 --directory public`. The storefront requires no build step.

The Supabase schema and sample seed are in `supabase/catalog.sql`. The public catalog is read-only and row level security exposes active items. To deploy against a separate Supabase project, run `catalog.sql` followed by `wholesale-products.sql` once and update the project URL and publishable key in `public/catalog.js`. Never place a service role key in that file.

## Customer accounts and quotes

1. Apply `supabase/wholesale-quotes.sql` to the catalog project.
2. In Supabase Auth, enable email and password sign-in and email confirmation. Set the Site URL to your storefront and allow the root URLs of any storefront environments you use for confirmation and password reset links. Configure SMTP for production email delivery.
3. Verify signup, confirmation, sign-in, password reset, and cart quote submission against that project.

Customers can review their own recent requests in Account. The quote function validates current product availability and quantity before storing a request. Store operators can review requests in the Supabase `wholesale_quotes` table and set the status to Requested, Quoted, or Closed. Quotes do not reserve stock or collect payment. The catalog contains sample prices and availability, and the cart persists in local storage.
