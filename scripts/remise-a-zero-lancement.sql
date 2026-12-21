-- Remise à zéro avant le lancement : supprime tout l'historique de test.
-- GARDE : restaurants, menus, catégories, comptes, adresses des clients, promotions, réglages.
-- SUPPRIME : commandes (et leurs articles), livraisons, avis, messages, signalements,
-- versements, et l'ancien menu masqué du Viceto.
-- REMET À ZÉRO : notes des restaurants, soldes et points de fidélité, compteurs des codes promo.
-- Tout se fait en une fois : si une étape échoue, rien ne change.
do $$
begin
  delete from public.messages;
  delete from public.signalements;
  delete from public.reviews;
  delete from public.deliveries;
  delete from public.versements;
  delete from public.order_items;
  delete from public.orders;

  -- Ancien menu masqué du Viceto (gardé jusqu'ici à cause des anciennes commandes)
  delete from public.menu_items
   where categorie_id in (select id from public.menu_categories where nom = 'Ancien menu (masqué)');
  delete from public.menu_categories where nom = 'Ancien menu (masqué)';

  update public.restaurants set note_moyenne = 0;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'solde') then
    update public.profiles set solde = 0 where solde is distinct from 0;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'points_fidelite') then
    update public.profiles set points_fidelite = 0 where points_fidelite is distinct from 0;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'promo_codes' and column_name = 'nb_utilisations') then
    update public.promo_codes set nb_utilisations = 0;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'promotions' and column_name = 'utilisations') then
    update public.promotions set utilisations = 0;
  end if;
end $$;

-- Vérification : tout doit être à 0, et les menus doivent être intacts
select
  (select count(*) from public.orders)      as commandes,
  (select count(*) from public.reviews)     as avis,
  (select count(*) from public.messages)    as messages,
  (select count(*) from public.deliveries)  as livraisons,
  (select count(*) from public.versements)  as versements,
  (select count(*) from public.restaurants) as restaurants,
  (select count(*) from public.menu_items)  as plats,
  (select count(*) from public.profiles)    as comptes;
