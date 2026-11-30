drop policy "admins manage restaurant tables" on public.dining_tables;
create policy "admins insert restaurant tables" on public.dining_tables
for insert to authenticated with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins update restaurant tables" on public.dining_tables
for update to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id and p.role in ('owner','admin') and p.is_active
)) with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins delete restaurant tables" on public.dining_tables
for delete to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id and p.role in ('owner','admin') and p.is_active
));

drop policy "admins manage menu categories" on public.menu_categories;
create policy "admins insert menu categories" on public.menu_categories
for insert to authenticated with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins update menu categories" on public.menu_categories
for update to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id and p.role in ('owner','admin') and p.is_active
)) with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins delete menu categories" on public.menu_categories
for delete to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id and p.role in ('owner','admin') and p.is_active
));

drop policy "admins manage menu items" on public.menu_items;
create policy "admins insert menu items" on public.menu_items
for insert to authenticated with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins update menu items" on public.menu_items
for update to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id and p.role in ('owner','admin') and p.is_active
)) with check (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id and p.role in ('owner','admin') and p.is_active
));
create policy "admins delete menu items" on public.menu_items
for delete to authenticated using (exists (
  select 1 from public.profiles p where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id and p.role in ('owner','admin') and p.is_active
));

alter table public.menu_items drop constraint menu_items_category_id_restaurant_id_fkey;
alter table public.menu_items add constraint menu_items_category_id_restaurant_id_fkey
  foreign key (category_id, restaurant_id)
  references public.menu_categories(id, restaurant_id)
  on delete set null (category_id);

alter table public.order_items drop constraint order_items_menu_item_id_restaurant_id_fkey;
alter table public.order_items add constraint order_items_menu_item_id_restaurant_id_fkey
  foreign key (menu_item_id, restaurant_id)
  references public.menu_items(id, restaurant_id)
  on delete set null (menu_item_id);
