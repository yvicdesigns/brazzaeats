-- Audit sécurité du 31/12/2026.
-- 1. decrementer_stock : n'importe qui (même non connecté) pouvait mettre à zéro le stock de
--    n'importe quel plat. Désormais : seulement le serveur, l'admin, ou un client qui vient de
--    commander ce plat (commande de moins de 15 minutes), et jamais plus que la quantité commandée.
create or replace function public.decrementer_stock(p_menu_item_id uuid, p_quantite integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qte_commandee integer;
begin
  if p_quantite is null or p_quantite <= 0 then return; end if;
  if auth.role() is distinct from 'service_role' and not is_admin() then
    select coalesce(sum(oi.quantite), 0) into v_qte_commandee
      from order_items oi join orders o on o.id = oi.order_id
     where o.client_id = auth.uid() and oi.menu_item_id = p_menu_item_id
       and o.created_at > now() - interval '15 minutes';
    if v_qte_commandee = 0 then return; end if;
    p_quantite := least(p_quantite, v_qte_commandee);
  end if;
  update menu_items
     set stock_quantite = greatest(stock_quantite - p_quantite, 0)
   where id = p_menu_item_id and stock_quantite is not null;
end;
$$;
revoke all on function public.decrementer_stock(uuid, integer) from public, anon;
grant execute on function public.decrementer_stock(uuid, integer) to authenticated;

-- 2. utiliser_promo : un visiteur non connecté pouvait épuiser le quota d'un code promo.
--    On ne commande que connecté : réservé aux comptes connectés.
revoke all on function public.utiliser_promo(text) from public, anon;
grant execute on function public.utiliser_promo(text) to authenticated;

-- 3. recalculer_portions : sans risque (recalcule la bonne valeur), mais inutile aux visiteurs.
revoke all on function public.recalculer_portions(uuid) from public, anon;
grant execute on function public.recalculer_portions(uuid) to authenticated;
