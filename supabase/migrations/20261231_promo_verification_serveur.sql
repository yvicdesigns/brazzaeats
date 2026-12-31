-- Codes promo vérifiés côté serveur : le client n'a plus besoin de lister
-- les tables promotions / promo_codes, il demande un seul code à la fois.

create or replace function public.verifier_code_promo(p_code text, p_restaurant_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  r promotions;
  p promo_codes;
begin
  if auth.uid() is null or v_code = '' then
    return null;
  end if;

  select * into r from promotions
   where code = v_code and restaurant_id = p_restaurant_id and actif
     and date_debut <= current_date and date_fin >= current_date
   limit 1;
  if found then
    return json_build_object(
      'source', 'restaurant', 'id', r.id, 'code', r.code, 'type', r.type, 'valeur', r.valeur,
      'restaurant_id', r.restaurant_id,
      'epuise', r.usage_limit is not null and coalesce(r.nb_utilisations, 0) >= r.usage_limit,
      'nb_utilisations', coalesce(r.nb_utilisations, 0));
  end if;

  select * into p from promo_codes where code = v_code and actif limit 1;
  if found then
    return json_build_object(
      'source', 'platform', 'id', p.id, 'code', p.code, 'type', p.type, 'valeur', p.valeur,
      'min_commande', p.min_commande,
      'expire', p.date_expiration is not null and p.date_expiration < now(),
      'epuise', p.max_utilisations is not null and p.utilisations >= p.max_utilisations);
  end if;

  return null;
end;
$$;

-- Compte une utilisation d'une promo restaurant (avant : le client tentait un
-- UPDATE refusé par la sécurité, le compteur ne montait jamais).
create or replace function public.utiliser_promotion_restaurant(p_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  r promotions;
begin
  if auth.uid() is null then
    return json_build_object('ok', false);
  end if;
  select * into r from promotions where id = p_id and actif for update;
  if not found then
    return json_build_object('ok', false, 'erreur', 'Code introuvable');
  end if;
  -- Seul un client qui vient de commander dans ce restaurant peut compter une utilisation
  if not exists (
    select 1 from orders
     where client_id = auth.uid() and restaurant_id = r.restaurant_id
       and created_at > now() - interval '15 minutes'
  ) then
    return json_build_object('ok', false, 'erreur', 'Aucune commande récente');
  end if;
  if r.usage_limit is not null and coalesce(r.nb_utilisations, 0) >= r.usage_limit then
    return json_build_object('ok', false, 'erreur', 'Quota atteint');
  end if;
  update promotions set nb_utilisations = coalesce(nb_utilisations, 0) + 1 where id = r.id;
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.verifier_code_promo(text, uuid) from public, anon;
revoke all on function public.utiliser_promotion_restaurant(uuid) from public, anon;
grant execute on function public.verifier_code_promo(text, uuid) to authenticated;
grant execute on function public.utiliser_promotion_restaurant(uuid) to authenticated;

-- À FAIRE après la sortie des nouvelles versions des stores (les anciennes
-- lisent encore les tables directement) :
--   drop policy "client_read_actif" on promo_codes;
--   drop policy "promotions: lecture publique (actives)" on promotions;
--   create policy "promotions: lecture propriétaire" on promotions for select
--     using (owns_restaurant(restaurant_id) or is_admin());
