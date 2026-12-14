-- Staff can still add and edit products; only admins can delete them.
-- One transaction, so a failure leaves the existing rules as they were.
begin;
drop policy if exists "store users can delete products" on public.products;
create policy "admins can delete products" on public.products for delete to authenticated
  using ((select public.is_admin()));
commit;
