-- ============================================================
-- Stock, recettes et inventaire par restaurant (sur le modèle de Keyzzeria).
-- Chaque restaurant saisit lui-même :
--   · ses produits (ingrédients, boissons, emballages) et leur stock ;
--   · la recette de ses plats (ce qu'un plat consomme de chaque produit).
-- Le système calcule alors le nombre de portions encore possibles pour chaque plat
-- (menu_items.portions_possibles), déduit le stock quand une commande est acceptée,
-- le rend si elle est annulée, et garde l'historique de chaque mouvement.
-- ============================================================

-- 1. Produits en stock -------------------------------------------------------
create table if not exists public.stock_produits (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  nom             text not null check (length(trim(nom)) > 0),
  unite           text not null check (unite in ('kg', 'g', 'l', 'ml', 'piece')),
  categorie       text not null default 'ingredient' check (categorie in ('ingredient', 'boisson', 'emballage')),
  stock_actuel    numeric not null default 0 check (stock_actuel >= 0),
  seuil_alerte    numeric not null default 0 check (seuil_alerte >= 0),
  cout_unitaire   numeric not null default 0 check (cout_unitaire >= 0),
  actif           boolean not null default true,
  ordre           integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists stock_produits_restaurant_idx on public.stock_produits (restaurant_id);

-- 2. Recettes : ce qu'un plat consomme de chaque produit (dans l'unité du produit)
create table if not exists public.recettes (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  menu_item_id    uuid not null references public.menu_items(id) on delete cascade,
  produit_id      uuid not null references public.stock_produits(id) on delete cascade,
  quantite        numeric not null check (quantite > 0),
  created_at      timestamptz not null default now(),
  unique (menu_item_id, produit_id)
);
create index if not exists recettes_produit_idx on public.recettes (produit_id);

-- 3. Mouvements : tout changement de stock laisse une trace -------------------
create table if not exists public.mouvements_stock (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  produit_id      uuid not null references public.stock_produits(id) on delete cascade,
  quantite        numeric not null,  -- positif = entrée, négatif = sortie
  type            text not null check (type in ('initial', 'achat', 'vente', 'annulation', 'perte', 'inventaire', 'ajustement')),
  order_id        uuid references public.orders(id) on delete set null,
  note            text,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists mouvements_stock_produit_idx on public.mouvements_stock (produit_id, created_at desc);
create index if not exists mouvements_stock_order_idx   on public.mouvements_stock (order_id);

-- 4. Inventaires : comptage réel, comparé à ce que le système attendait ----------
create table if not exists public.inventaires (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  created_by      uuid references public.profiles(id) on delete set null,
  note            text,
  created_at      timestamptz not null default now()
);
create table if not exists public.inventaire_lignes (
  id              uuid primary key default gen_random_uuid(),
  inventaire_id   uuid not null references public.inventaires(id) on delete cascade,
  produit_id      uuid references public.stock_produits(id) on delete set null,
  nom             text not null,
  unite           text not null,
  stock_attendu   numeric not null,
  stock_compte    numeric not null check (stock_compte >= 0),
  cout_unitaire   numeric not null default 0,
  motif           text
);

-- 5. Portions encore possibles, tenues à jour sur le plat -----------------------
alter table public.menu_items add column if not exists portions_possibles integer;

create or replace function public.recalculer_portions(p_menu_item uuid)
returns void language sql security definer set search_path = public as $$
  update menu_items m
     set portions_possibles = (
       select min(floor(p.stock_actuel / r.quantite + 1e-9))::int
         from recettes r join stock_produits p on p.id = r.produit_id and p.actif
        where r.menu_item_id = m.id
     )
   where m.id = p_menu_item;
$$;

create or replace function public.trg_recettes_portions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform recalculer_portions(old.menu_item_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform recalculer_portions(new.menu_item_id); end if;
  return null;
end;
$$;
drop trigger if exists trg_recettes_portions on public.recettes;
create trigger trg_recettes_portions after insert or update or delete on public.recettes
  for each row execute function public.trg_recettes_portions();

-- Quand le stock (ou l'activation) d'un produit change, on recalcule les plats qui l'utilisent.
create or replace function public.trg_produit_portions_apres()
returns trigger language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  for v in select distinct menu_item_id from recettes where produit_id = new.id loop
    perform recalculer_portions(v);
  end loop;
  return null;
end;
$$;
drop trigger if exists trg_produit_portions on public.stock_produits;
drop trigger if exists trg_produit_portions_apres on public.stock_produits;
create trigger trg_produit_portions_apres after update of stock_actuel, actif on public.stock_produits
  for each row execute function public.trg_produit_portions_apres();

-- 6. Cohérence : une recette relie un plat et un produit du même restaurant -----
create or replace function public.verifier_recette()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from menu_items where id = new.menu_item_id and restaurant_id = new.restaurant_id)
     or not exists (select 1 from stock_produits where id = new.produit_id and restaurant_id = new.restaurant_id) then
    raise exception 'Le plat et le produit doivent appartenir au même restaurant';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_verifier_recette on public.recettes;
create trigger trg_verifier_recette before insert or update on public.recettes
  for each row execute function public.verifier_recette();

-- 7. Stock initial : un produit créé avec du stock laisse un mouvement « initial »
create or replace function public.trg_produit_initial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock_actuel > 0 then
    insert into mouvements_stock (restaurant_id, produit_id, quantite, type, note, created_by)
    values (new.restaurant_id, new.id, new.stock_actuel, 'initial', 'Stock de départ', auth.uid());
  end if;
  return null;
end;
$$;
drop trigger if exists trg_produit_initial on public.stock_produits;
create trigger trg_produit_initial after insert on public.stock_produits
  for each row execute function public.trg_produit_initial();

-- 8. Entrées et sorties manuelles (achat, perte, ajustement) --------------------
create or replace function public.ajuster_stock(p_produit uuid, p_quantite numeric, p_type text, p_note text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_resto uuid;
  v_nouveau numeric;
begin
  select restaurant_id into v_resto from stock_produits where id = p_produit;
  if v_resto is null then raise exception 'Produit introuvable'; end if;
  if not (owns_restaurant(v_resto) or is_admin()) then raise exception 'Non autorisé'; end if;
  if p_type not in ('achat', 'perte', 'ajustement') then raise exception 'Type de mouvement invalide'; end if;
  if p_quantite = 0 then raise exception 'Quantité nulle'; end if;

  update stock_produits set stock_actuel = greatest(0, stock_actuel + p_quantite), updated_at = now()
   where id = p_produit returning stock_actuel into v_nouveau;
  insert into mouvements_stock (restaurant_id, produit_id, quantite, type, note, created_by)
  values (v_resto, p_produit, p_quantite, p_type, nullif(trim(p_note), ''), auth.uid());
  return v_nouveau;
end;
$$;
grant execute on function public.ajuster_stock(uuid, numeric, text, text) to authenticated;

-- 9. Inventaire : on remplace le stock attendu par le stock compté --------------
-- p_lignes : [{ "produit_id": "...", "compte": 12.5, "motif": "casse" }, ...]
create or replace function public.enregistrer_inventaire(p_restaurant uuid, p_lignes jsonb, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inv uuid;
  l jsonb;
  p stock_produits%rowtype;
  v_compte numeric;
begin
  if not (owns_restaurant(p_restaurant) or is_admin()) then raise exception 'Non autorisé'; end if;
  insert into inventaires (restaurant_id, created_by, note) values (p_restaurant, auth.uid(), nullif(trim(p_note), ''))
  returning id into v_inv;

  for l in select * from jsonb_array_elements(p_lignes) loop
    select * into p from stock_produits where id = (l->>'produit_id')::uuid and restaurant_id = p_restaurant for update;
    if not found then continue; end if;
    v_compte := greatest(0, (l->>'compte')::numeric);
    insert into inventaire_lignes (inventaire_id, produit_id, nom, unite, stock_attendu, stock_compte, cout_unitaire, motif)
    values (v_inv, p.id, p.nom, p.unite, p.stock_actuel, v_compte, p.cout_unitaire, nullif(trim(l->>'motif'), ''));
    if v_compte <> p.stock_actuel then
      update stock_produits set stock_actuel = v_compte, updated_at = now() where id = p.id;
      insert into mouvements_stock (restaurant_id, produit_id, quantite, type, note, created_by)
      values (p_restaurant, p.id, v_compte - p.stock_actuel, 'inventaire', nullif(trim(l->>'motif'), ''), auth.uid());
    end if;
  end loop;
  return v_inv;
end;
$$;
grant execute on function public.enregistrer_inventaire(uuid, jsonb, text) to authenticated;

-- 10. Commandes : déduction à l'acceptation, restitution à l'annulation ----------
create or replace function public.stock_selon_commande()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  deja_deduit boolean;
  deja_rendu  boolean;
  c record;
begin
  select exists (select 1 from mouvements_stock where order_id = new.id and type = 'vente'),
         exists (select 1 from mouvements_stock where order_id = new.id and type = 'annulation')
    into deja_deduit, deja_rendu;

  -- Acceptée (ou vente comptoir créée directement acceptée) : on déduit, une seule fois
  if new.statut in ('acceptée', 'en_préparation', 'prête', 'en_livraison', 'livrée') and not deja_deduit then
    for c in
      select r.produit_id, sum(r.quantite * oi.quantite) as qte
        from order_items oi join recettes r on r.menu_item_id = oi.menu_item_id
       where oi.order_id = new.id
       group by r.produit_id
    loop
      update stock_produits set stock_actuel = greatest(0, stock_actuel - c.qte), updated_at = now()
       where id = c.produit_id;
      insert into mouvements_stock (restaurant_id, produit_id, quantite, type, order_id, note)
      values (new.restaurant_id, c.produit_id, -c.qte, 'vente', new.id, 'Commande #' || upper(left(new.id::text, 6)));
    end loop;

  -- Annulée après déduction : on rend ce qui avait été déduit, une seule fois
  elsif new.statut = 'annulée' and deja_deduit and not deja_rendu then
    for c in
      select produit_id, -sum(quantite) as qte from mouvements_stock
       where order_id = new.id and type = 'vente' group by produit_id
    loop
      update stock_produits set stock_actuel = stock_actuel + c.qte, updated_at = now() where id = c.produit_id;
      insert into mouvements_stock (restaurant_id, produit_id, quantite, type, order_id, note)
      values (new.restaurant_id, c.produit_id, c.qte, 'annulation', new.id, 'Commande #' || upper(left(new.id::text, 6)) || ' annulée');
    end loop;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_stock_commande_maj on public.orders;
create trigger trg_stock_commande_maj after update of statut on public.orders
  for each row when (old.statut is distinct from new.statut)
  execute function public.stock_selon_commande();
-- Vente comptoir : les articles sont enregistrés après la commande, la déduction se fait
-- donc à l'insertion de chaque article quand la commande est déjà acceptée.
create or replace function public.stock_article_comptoir()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_cmd orders%rowtype;
  r record;
begin
  select * into v_cmd from orders where id = new.order_id;
  if v_cmd.statut not in ('acceptée', 'en_préparation', 'prête', 'en_livraison', 'livrée') then return null; end if;
  for r in select produit_id, quantite from recettes where menu_item_id = new.menu_item_id loop
    update stock_produits set stock_actuel = greatest(0, stock_actuel - r.quantite * new.quantite), updated_at = now()
     where id = r.produit_id;
    insert into mouvements_stock (restaurant_id, produit_id, quantite, type, order_id, note)
    values (v_cmd.restaurant_id, r.produit_id, -(r.quantite * new.quantite), 'vente', v_cmd.id,
            'Commande #' || upper(left(v_cmd.id::text, 6)));
  end loop;
  return null;
end;
$$;
drop trigger if exists trg_stock_article_comptoir on public.order_items;
create trigger trg_stock_article_comptoir after insert on public.order_items
  for each row execute function public.stock_article_comptoir();

-- 11. Droits : chaque restaurant ne voit et ne gère que son propre stock ------------
alter table public.stock_produits    enable row level security;
alter table public.recettes          enable row level security;
alter table public.mouvements_stock  enable row level security;
alter table public.inventaires       enable row level security;
alter table public.inventaire_lignes enable row level security;

drop policy if exists stock_produits_restaurant on public.stock_produits;
create policy stock_produits_restaurant on public.stock_produits for all to authenticated
  using (owns_restaurant(restaurant_id) or is_admin())
  with check (owns_restaurant(restaurant_id) or is_admin());

drop policy if exists recettes_restaurant on public.recettes;
create policy recettes_restaurant on public.recettes for all to authenticated
  using (owns_restaurant(restaurant_id) or is_admin())
  with check (owns_restaurant(restaurant_id) or is_admin());

drop policy if exists mouvements_stock_lecture on public.mouvements_stock;
create policy mouvements_stock_lecture on public.mouvements_stock for select to authenticated
  using (owns_restaurant(restaurant_id) or is_admin());

drop policy if exists inventaires_lecture on public.inventaires;
create policy inventaires_lecture on public.inventaires for select to authenticated
  using (owns_restaurant(restaurant_id) or is_admin());

drop policy if exists inventaire_lignes_lecture on public.inventaire_lignes;
create policy inventaire_lignes_lecture on public.inventaire_lignes for select to authenticated
  using (exists (select 1 from inventaires i where i.id = inventaire_id and (owns_restaurant(i.restaurant_id) or is_admin())));

-- Le stock ne change que par les fonctions ci-dessus (achat, perte, inventaire, commandes),
-- jamais par une modification directe : chaque changement garde ainsi sa trace.
revoke update on public.stock_produits from authenticated, anon;
grant update (nom, unite, categorie, seuil_alerte, cout_unitaire, actif, ordre, updated_at) on public.stock_produits to authenticated;
grant select, insert, delete on public.stock_produits to authenticated;
grant select, insert, update, delete on public.recettes to authenticated;
grant select on public.mouvements_stock, public.inventaires, public.inventaire_lignes to authenticated;
