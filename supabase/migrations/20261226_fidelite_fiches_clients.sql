-- ============================================================
-- Fiches clients et carte de fidélité, propres à chaque restaurant.
--   · fiches_clients : le carnet de clients du restaurant (clients de l'app
--     et clients venus sur place, retrouvés par leur numéro de téléphone),
--     avec les notes, l'anniversaire et la carte de fidélité.
--   · fidelite_programmes : la règle choisie par le restaurant
--     (ex. « 10 commandes = 1 plat offert »).
--   · fidelite_mouvements : chaque tampon gagné, récompense donnée ou correction.
-- Les tampons se comptent tout seuls :
--   · commande dans l'app : quand elle est livrée (ou remise au client) ;
--   · vente au comptoir avec un numéro : dès qu'elle est encaissée.
-- Une commande annulée retire son tampon.
-- ============================================================

-- 0. Numéro de téléphone « propre » : chiffres seulement, sans l'indicatif 242
create or replace function public.normaliser_tel(p text)
returns text language sql immutable set search_path = public as $$
  select nullif(regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^(00)?242', ''), '');
$$;

-- 1. Règle de fidélité du restaurant ------------------------------------------
create table if not exists public.fidelite_programmes (
  restaurant_id       uuid primary key references public.restaurants(id) on delete cascade,
  actif               boolean not null default false,
  commandes_requises  integer not null default 10 check (commandes_requises between 2 and 50),
  recompense          text    not null default '1 plat offert' check (length(trim(recompense)) between 1 and 80),
  montant_min         integer not null default 0 check (montant_min >= 0),
  updated_at          timestamptz not null default now()
);

-- 2. Fiches clients ------------------------------------------------------------
create table if not exists public.fiches_clients (
  id                    uuid primary key default gen_random_uuid(),
  restaurant_id         uuid not null references public.restaurants(id) on delete cascade,
  client_id             uuid references public.profiles(id) on delete set null,  -- compte Zandofood, s'il en a un
  nom                   text not null default '' ,
  telephone             text,          -- toujours normalisé (voir normaliser_tel)
  anniversaire          date,          -- seuls le jour et le mois comptent
  notes                 text,
  tampons               integer not null default 0 check (tampons >= 0),
  recompenses_dispo     integer not null default 0 check (recompenses_dispo >= 0),
  recompenses_donnees   integer not null default 0 check (recompenses_donnees >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index if not exists fiches_clients_resto_client_uidx on public.fiches_clients (restaurant_id, client_id) where client_id is not null;
create unique index if not exists fiches_clients_resto_tel_uidx    on public.fiches_clients (restaurant_id, telephone) where telephone is not null;
create index if not exists fiches_clients_client_idx on public.fiches_clients (client_id);

create or replace function public.trg_fiche_normaliser()
returns trigger language plpgsql set search_path = public as $$
begin
  new.telephone  := normaliser_tel(new.telephone);
  new.nom        := trim(coalesce(new.nom, ''));
  new.notes      := nullif(trim(coalesce(new.notes, '')), '');
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_fiche_normaliser on public.fiches_clients;
create trigger trg_fiche_normaliser before insert or update on public.fiches_clients
  for each row execute function public.trg_fiche_normaliser();

-- 3. Historique de la carte -----------------------------------------------------
create table if not exists public.fidelite_mouvements (
  id              uuid primary key default gen_random_uuid(),
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  fiche_id        uuid not null references public.fiches_clients(id) on delete cascade,
  order_id        uuid references public.orders(id) on delete set null,
  type            text not null check (type in ('tampon', 'retrait', 'recompense_gagnee', 'recompense_donnee', 'correction')),
  valeur          integer not null default 1,
  note            text,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists fidelite_mouvements_fiche_idx on public.fidelite_mouvements (fiche_id, created_at desc);
-- Une commande ne donne qu'un tampon, et ne le retire qu'une fois
create unique index if not exists fidelite_mouvements_order_uidx
  on public.fidelite_mouvements (order_id, type) where order_id is not null and type in ('tampon', 'retrait');

-- 4. Commandes : rattacher une vente comptoir à une fiche ----------------------
-- (une commande de l'app est reliée à la fiche par client_id, sans toucher à la commande)
alter table public.orders add column if not exists fiche_client_id uuid references public.fiches_clients(id) on delete set null;
create index if not exists orders_fiche_client_idx on public.orders (fiche_client_id) where fiche_client_id is not null;

-- Seul le restaurant peut rattacher une commande à une de SES fiches.
-- (security invoker : current_user est le vrai rôle qui écrit ; les fonctions
-- internes, elles, passent sans contrôle)
create or replace function public.verifier_fiche_commande()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.fiche_client_id is null then return new; end if;
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' and new.fiche_client_id is not distinct from old.fiche_client_id then return new; end if;
  if not (owns_restaurant(new.restaurant_id) or is_admin())
     or not exists (select 1 from fiches_clients where id = new.fiche_client_id and restaurant_id = new.restaurant_id) then
    new.fiche_client_id := case when tg_op = 'UPDATE' then old.fiche_client_id else null end;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_verifier_fiche_commande on public.orders;
create trigger trg_verifier_fiche_commande before insert or update of fiche_client_id on public.orders
  for each row execute function public.verifier_fiche_commande();

-- 5. Trouver (ou créer) la fiche d'un client de l'app --------------------------
-- Si le restaurant l'avait déjà inscrit au comptoir avec le même numéro, on relie
-- les deux : sa carte continue, qu'il commande dans l'app ou sur place.
create or replace function public.fiche_du_client(p_restaurant uuid, p_client uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_nom text;
  v_tel text;
begin
  select id into v_id from fiches_clients where restaurant_id = p_restaurant and client_id = p_client;
  if v_id is not null then return v_id; end if;

  select coalesce(nom, ''), normaliser_tel(telephone) into v_nom, v_tel from profiles where id = p_client;

  if v_tel is not null then
    update fiches_clients set client_id = p_client, nom = case when nom = '' then v_nom else nom end
     where restaurant_id = p_restaurant and telephone = v_tel and client_id is null
     returning id into v_id;
    if v_id is not null then return v_id; end if;
    -- Numéro déjà pris par une autre fiche reliée à un autre compte : on n'écrase rien
    if exists (select 1 from fiches_clients where restaurant_id = p_restaurant and telephone = v_tel) then
      v_tel := null;
    end if;
  end if;

  insert into fiches_clients (restaurant_id, client_id, nom, telephone)
  values (p_restaurant, p_client, coalesce(v_nom, ''), v_tel)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from fiches_clients where restaurant_id = p_restaurant and client_id = p_client;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.fiche_du_client(uuid, uuid) from public, anon, authenticated;

-- 6. Tampons selon le statut de la commande -------------------------------------
create or replace function public.fidelite_selon_commande()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_comptoir constant uuid := '98d20a88-56cb-48ae-8c2f-188f151914e1';
  v_prog     fidelite_programmes%rowtype;
  v_fiche    uuid;
  v_compte   boolean;
  v_deja     boolean;
  v_retire   boolean;
  v_tampons  integer;
begin
  select exists (select 1 from fidelite_mouvements where order_id = new.id and type = 'tampon'),
         exists (select 1 from fidelite_mouvements where order_id = new.id and type = 'retrait')
    into v_deja, v_retire;

  -- Annulée après avoir donné un tampon : on le retire (une seule fois)
  if new.statut = 'annulée' then
    if v_deja and not v_retire then
      select fiche_id into v_fiche from fidelite_mouvements where order_id = new.id and type = 'tampon' limit 1;
      select * into v_prog from fidelite_programmes where restaurant_id = new.restaurant_id;
      update fiches_clients set
        -- si le tampon avait complété la carte, on reprend la récompense pas encore donnée
        recompenses_dispo = case when tampons = 0 and recompenses_dispo > 0 then recompenses_dispo - 1 else recompenses_dispo end,
        tampons = case when tampons > 0 then tampons - 1
                       when recompenses_dispo > 0 then greatest(coalesce(v_prog.commandes_requises, 1) - 1, 0)
                       else 0 end
       where id = v_fiche;
      insert into fidelite_mouvements (restaurant_id, fiche_id, order_id, type, valeur, note)
      values (new.restaurant_id, v_fiche, new.id, 'retrait', -1, 'Commande #' || upper(left(new.id::text, 6)) || ' annulée');
    end if;
    return null;
  end if;

  if v_deja then return null; end if;

  -- Quand une commande compte-t-elle ?
  if new.client_id = v_comptoir then
    v_compte := new.fiche_client_id is not null
                and new.statut in ('acceptée', 'en_préparation', 'prête', 'en_livraison', 'livrée');
  else
    v_compte := new.statut = 'livrée';
  end if;
  if not v_compte then return null; end if;

  select * into v_prog from fidelite_programmes where restaurant_id = new.restaurant_id;

  -- La fiche est créée même sans programme actif : le carnet de clients se remplit tout seul
  v_fiche := coalesce(new.fiche_client_id,
                      case when new.client_id <> v_comptoir then fiche_du_client(new.restaurant_id, new.client_id) end);
  if v_fiche is null then return null; end if;

  if not coalesce(v_prog.actif, false) or coalesce(new.montant_total, 0) < v_prog.montant_min then
    return null;
  end if;

  insert into fidelite_mouvements (restaurant_id, fiche_id, order_id, type, valeur, note)
  values (new.restaurant_id, v_fiche, new.id, 'tampon', 1, 'Commande #' || upper(left(new.id::text, 6)))
  on conflict do nothing;
  if not found then return null; end if;

  update fiches_clients set tampons = tampons + 1 where id = v_fiche returning tampons into v_tampons;

  if v_tampons >= v_prog.commandes_requises then
    update fiches_clients
       set tampons = tampons - v_prog.commandes_requises, recompenses_dispo = recompenses_dispo + 1
     where id = v_fiche;
    insert into fidelite_mouvements (restaurant_id, fiche_id, order_id, type, valeur, note)
    values (new.restaurant_id, v_fiche, null, 'recompense_gagnee', 1, v_prog.recompense);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_fidelite_commande_maj on public.orders;
create trigger trg_fidelite_commande_maj after update of statut on public.orders
  for each row when (old.statut is distinct from new.statut)
  execute function public.fidelite_selon_commande();

-- Vente comptoir : créée directement « acceptée »
drop trigger if exists trg_fidelite_commande_ins on public.orders;
create trigger trg_fidelite_commande_ins after insert on public.orders
  for each row when (new.fiche_client_id is not null)
  execute function public.fidelite_selon_commande();

-- 7. Actions du restaurant ----------------------------------------------------------

-- Retrouver ou inscrire un client par son numéro (vente comptoir, ajout manuel)
create or replace function public.fiche_par_telephone(p_restaurant uuid, p_telephone text, p_nom text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_tel text := normaliser_tel(p_telephone);
  v_id  uuid;
begin
  if not (owns_restaurant(p_restaurant) or is_admin()) then raise exception 'Non autorisé'; end if;
  if v_tel is null or length(v_tel) < 6 then raise exception 'Numéro de téléphone invalide'; end if;

  select id into v_id from fiches_clients where restaurant_id = p_restaurant and telephone = v_tel;
  if v_id is not null then
    if nullif(trim(coalesce(p_nom, '')), '') is not null then
      update fiches_clients set nom = trim(p_nom) where id = v_id and nom = '';
    end if;
    return v_id;
  end if;

  insert into fiches_clients (restaurant_id, nom, telephone)
  values (p_restaurant, coalesce(trim(p_nom), ''), v_tel)
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.fiche_par_telephone(uuid, text, text) to authenticated;

-- Donner une récompense gagnée
create or replace function public.donner_recompense(p_fiche uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  f fiches_clients%rowtype;
begin
  select * into f from fiches_clients where id = p_fiche for update;
  if not found then raise exception 'Client introuvable'; end if;
  if not (owns_restaurant(f.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;
  if f.recompenses_dispo < 1 then raise exception 'Ce client n''a pas de récompense à recevoir'; end if;

  update fiches_clients set recompenses_dispo = recompenses_dispo - 1, recompenses_donnees = recompenses_donnees + 1
   where id = p_fiche;
  insert into fidelite_mouvements (restaurant_id, fiche_id, type, valeur, note, created_by)
  values (f.restaurant_id, p_fiche, 'recompense_donnee', 1,
          (select recompense from fidelite_programmes where restaurant_id = f.restaurant_id), auth.uid());
  return f.recompenses_dispo - 1;
end;
$$;
grant execute on function public.donner_recompense(uuid) to authenticated;

-- Corriger la carte à la main (+1 / -1 tampon), avec un motif
create or replace function public.corriger_tampons(p_fiche uuid, p_delta integer, p_note text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  f fiches_clients%rowtype;
  v_prog fidelite_programmes%rowtype;
  v_tampons integer;
begin
  if p_delta not in (-1, 1) then raise exception 'Correction invalide'; end if;
  select * into f from fiches_clients where id = p_fiche for update;
  if not found then raise exception 'Client introuvable'; end if;
  if not (owns_restaurant(f.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;
  if p_delta < 0 and f.tampons = 0 then raise exception 'La carte est déjà à zéro'; end if;

  select * into v_prog from fidelite_programmes where restaurant_id = f.restaurant_id;
  v_tampons := f.tampons + p_delta;

  insert into fidelite_mouvements (restaurant_id, fiche_id, type, valeur, note, created_by)
  values (f.restaurant_id, p_fiche, 'correction', p_delta, nullif(trim(coalesce(p_note, '')), ''), auth.uid());

  if v_prog.restaurant_id is not null and v_tampons >= v_prog.commandes_requises then
    update fiches_clients set tampons = v_tampons - v_prog.commandes_requises, recompenses_dispo = recompenses_dispo + 1
     where id = p_fiche;
    insert into fidelite_mouvements (restaurant_id, fiche_id, type, valeur, note, created_by)
    values (f.restaurant_id, p_fiche, 'recompense_gagnee', 1, v_prog.recompense, auth.uid());
    return v_tampons - v_prog.commandes_requises;
  end if;

  update fiches_clients set tampons = v_tampons where id = p_fiche;
  return v_tampons;
end;
$$;
grant execute on function public.corriger_tampons(uuid, integer, text) to authenticated;

-- 8. Côté client : ses cartes (sans les notes privées du restaurant) -------------
create or replace function public.mes_cartes_fidelite()
returns table (
  restaurant_id uuid, restaurant_nom text, restaurant_slug text, restaurant_logo text,
  tampons integer, commandes_requises integer, recompense text, recompenses_dispo integer
) language sql stable security definer set search_path = public as $$
  select r.id, r.nom, r.slug, r.logo_url, f.tampons, p.commandes_requises, p.recompense, f.recompenses_dispo
    from fiches_clients f
    join fidelite_programmes p on p.restaurant_id = f.restaurant_id and p.actif
    join restaurants r on r.id = f.restaurant_id
   where f.client_id = auth.uid()
   order by f.recompenses_dispo desc, f.tampons desc;
$$;
revoke execute on function public.mes_cartes_fidelite() from public, anon;
grant execute on function public.mes_cartes_fidelite() to authenticated;

-- 9. Droits --------------------------------------------------------------------
alter table public.fidelite_programmes  enable row level security;
alter table public.fiches_clients       enable row level security;
alter table public.fidelite_mouvements  enable row level security;

-- La règle d'un programme actif est publique (affichée sur la page du restaurant)
drop policy if exists fidelite_programmes_lecture on public.fidelite_programmes;
create policy fidelite_programmes_lecture on public.fidelite_programmes for select to anon, authenticated
  using (actif or owns_restaurant(restaurant_id) or is_admin());
drop policy if exists fidelite_programmes_gestion on public.fidelite_programmes;
create policy fidelite_programmes_gestion on public.fidelite_programmes for all to authenticated
  using (owns_restaurant(restaurant_id) or is_admin())
  with check (owns_restaurant(restaurant_id) or is_admin());

-- Le carnet de clients n'est visible que par son restaurant
drop policy if exists fiches_clients_restaurant on public.fiches_clients;
create policy fiches_clients_restaurant on public.fiches_clients for all to authenticated
  using (owns_restaurant(restaurant_id) or is_admin())
  with check (owns_restaurant(restaurant_id) or is_admin());

drop policy if exists fidelite_mouvements_lecture on public.fidelite_mouvements;
create policy fidelite_mouvements_lecture on public.fidelite_mouvements for select to authenticated
  using (owns_restaurant(restaurant_id) or is_admin());

grant select on public.fidelite_programmes to anon;
grant select, insert, update, delete on public.fidelite_programmes to authenticated;
-- Les compteurs de la carte ne changent que par les fonctions ci-dessus
revoke all on public.fiches_clients from anon, authenticated;
grant select, delete on public.fiches_clients to authenticated;
grant insert (restaurant_id, nom, telephone, anniversaire, notes) on public.fiches_clients to authenticated;
grant update (nom, telephone, anniversaire, notes, updated_at) on public.fiches_clients to authenticated;
grant select on public.fidelite_mouvements to authenticated;
revoke all on public.fidelite_mouvements from anon;

-- 10. Remplir le carnet avec les clients qui ont déjà commandé -----------------
-- (aucun tampon rétroactif : la carte démarre quand le restaurant l'active)
do $$
declare r record;
begin
  for r in
    select distinct restaurant_id, client_id from orders
     where statut = 'livrée' and client_id is not null and client_id <> '98d20a88-56cb-48ae-8c2f-188f151914e1'
  loop
    perform fiche_du_client(r.restaurant_id, r.client_id);
  end loop;
end $$;

-- Vérification
select (select count(*) from fiches_clients) as fiches, (select count(*) from fidelite_programmes) as programmes;
