-- ============================================================
-- Caisse du restaurant (sur place et à emporter), pensée pour tablette et téléphone.
--   · caisse_sessions : une caisse ouverte avec un fond de départ, fermée le soir
--     avec le comptage des espèces (attendu, compté, écart).
--   · caisse_mouvements : sorties et entrées d'espèces (achat au marché, monnaie…).
--   · encaisser_vente() : enregistre une vente en une fois. Les prix sont relus
--     dans le menu (le téléphone n'impose pas ses prix). La vente porte un
--     identifiant créé sur l'appareil : si internet coupe, l'appareil la renvoie
--     plus tard et elle n'est jamais enregistrée deux fois.
--   · Le stock et la carte de fidélité suivent tout seuls (déclencheurs existants).
-- ============================================================

-- 1. Sessions de caisse ---------------------------------------------------------
create table if not exists public.caisse_sessions (
  id                  uuid primary key default gen_random_uuid(),
  restaurant_id       uuid not null references public.restaurants(id) on delete cascade,
  statut              text not null default 'ouverte' check (statut in ('ouverte', 'fermee')),
  fond_depart         integer not null default 0 check (fond_depart >= 0),
  ouverte_par         uuid references public.profiles(id) on delete set null,
  ouverte_at          timestamptz not null default now(),
  fermee_par          uuid references public.profiles(id) on delete set null,
  fermee_at           timestamptz,
  -- Chiffres figés à la fermeture
  nb_ventes           integer,
  nb_annulees         integer,
  total_ventes        integer,
  total_especes       integer,
  total_mobile_money  integer,
  total_remises       integer,
  entrees             integer,
  sorties             integer,
  especes_attendues   integer,
  especes_comptees    integer,
  ecart               integer,
  note                text
);
create index if not exists caisse_sessions_resto_idx on public.caisse_sessions (restaurant_id, ouverte_at desc);
-- Une seule caisse ouverte à la fois par restaurant (tablette et téléphones partagent la même)
create unique index if not exists caisse_sessions_une_ouverte on public.caisse_sessions (restaurant_id) where statut = 'ouverte';

-- 2. Entrées / sorties d'espèces ---------------------------------------------------
create table if not exists public.caisse_mouvements (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.caisse_sessions(id) on delete cascade,
  restaurant_id   uuid not null references public.restaurants(id) on delete cascade,
  sens            text not null check (sens in ('entree', 'sortie')),
  montant         integer not null check (montant > 0),
  motif           text not null check (length(trim(motif)) > 0),
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists caisse_mouvements_session_idx on public.caisse_mouvements (session_id);

-- 3. Ce que la caisse ajoute aux commandes ------------------------------------------
alter table public.orders add column if not exists caisse_session_id uuid references public.caisse_sessions(id) on delete set null;
alter table public.orders add column if not exists sur_place        boolean;
alter table public.orders add column if not exists table_nom        text;
alter table public.orders add column if not exists remise_caisse    integer;
alter table public.orders add column if not exists especes_recues   integer;
create index if not exists orders_caisse_session_idx on public.orders (caisse_session_id) where caisse_session_id is not null;

-- La taille choisie (Petit, Grand…) est enfin gardée sur la ligne de commande
alter table public.order_items add column if not exists variante text;
alter table public.order_items add column if not exists offert   boolean not null default false;

-- 4. Ouvrir / fermer -------------------------------------------------------------------
create or replace function public.ouvrir_caisse(p_restaurant uuid, p_fond integer default 0)
returns public.caisse_sessions language plpgsql security definer set search_path = public as $$
declare s caisse_sessions%rowtype;
begin
  if not (owns_restaurant(p_restaurant) or is_admin()) then raise exception 'Non autorisé'; end if;
  -- Déjà ouverte (par un autre appareil) : on la reprend
  select * into s from caisse_sessions where restaurant_id = p_restaurant and statut = 'ouverte';
  if found then return s; end if;
  insert into caisse_sessions (restaurant_id, fond_depart, ouverte_par)
  values (p_restaurant, greatest(coalesce(p_fond, 0), 0), auth.uid())
  returning * into s;
  return s;
end;
$$;
grant execute on function public.ouvrir_caisse(uuid, integer) to authenticated;

-- Chiffres d'une session (en cours ou fermée), calculés à partir des ventes
create or replace function public.chiffres_caisse(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s caisse_sessions%rowtype;
  v jsonb;
begin
  select * into s from caisse_sessions where id = p_session;
  if not found then raise exception 'Caisse introuvable'; end if;
  if not (owns_restaurant(s.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;

  select jsonb_build_object(
    'nb_ventes',          count(*) filter (where o.statut <> 'annulée'),
    'nb_annulees',        count(*) filter (where o.statut = 'annulée'),
    'total_ventes',       coalesce(sum(o.montant_total) filter (where o.statut <> 'annulée'), 0),
    'total_especes',      coalesce(sum(o.montant_total) filter (where o.statut <> 'annulée' and o.mode_paiement = 'cash'), 0),
    'total_mobile_money', coalesce(sum(o.montant_total) filter (where o.statut <> 'annulée' and o.mode_paiement = 'mobile_money'), 0),
    'total_remises',      coalesce(sum(o.remise_caisse) filter (where o.statut <> 'annulée'), 0)
  ) into v
  from orders o where o.caisse_session_id = p_session;

  v := v || jsonb_build_object(
    'fond_depart', s.fond_depart,
    'entrees', coalesce((select sum(montant) from caisse_mouvements where session_id = p_session and sens = 'entree'), 0),
    'sorties', coalesce((select sum(montant) from caisse_mouvements where session_id = p_session and sens = 'sortie'), 0)
  );
  v := v || jsonb_build_object('especes_attendues',
    s.fond_depart + (v->>'total_especes')::int + (v->>'entrees')::int - (v->>'sorties')::int);
  return v;
end;
$$;
grant execute on function public.chiffres_caisse(uuid) to authenticated;

create or replace function public.fermer_caisse(p_session uuid, p_especes_comptees integer, p_note text default null)
returns public.caisse_sessions language plpgsql security definer set search_path = public as $$
declare
  s caisse_sessions%rowtype;
  c jsonb;
begin
  select * into s from caisse_sessions where id = p_session for update;
  if not found then raise exception 'Caisse introuvable'; end if;
  if not (owns_restaurant(s.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;
  if s.statut = 'fermee' then return s; end if;
  if p_especes_comptees is null or p_especes_comptees < 0 then raise exception 'Indiquez les espèces comptées'; end if;

  c := chiffres_caisse(p_session);
  update caisse_sessions set
    statut = 'fermee', fermee_par = auth.uid(), fermee_at = now(),
    nb_ventes = (c->>'nb_ventes')::int, nb_annulees = (c->>'nb_annulees')::int,
    total_ventes = (c->>'total_ventes')::int, total_especes = (c->>'total_especes')::int,
    total_mobile_money = (c->>'total_mobile_money')::int, total_remises = (c->>'total_remises')::int,
    entrees = (c->>'entrees')::int, sorties = (c->>'sorties')::int,
    especes_attendues = (c->>'especes_attendues')::int,
    especes_comptees = p_especes_comptees,
    ecart = p_especes_comptees - (c->>'especes_attendues')::int,
    note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_session
  returning * into s;
  return s;
end;
$$;
grant execute on function public.fermer_caisse(uuid, integer, text) to authenticated;

create or replace function public.mouvement_caisse(p_session uuid, p_sens text, p_montant integer, p_motif text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s caisse_sessions%rowtype;
  v_id uuid;
begin
  select * into s from caisse_sessions where id = p_session;
  if not found then raise exception 'Caisse introuvable'; end if;
  if not (owns_restaurant(s.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;
  if s.statut <> 'ouverte' then raise exception 'Cette caisse est fermée'; end if;
  if p_sens not in ('entree', 'sortie') then raise exception 'Mouvement invalide'; end if;
  if coalesce(p_montant, 0) <= 0 then raise exception 'Montant invalide'; end if;
  if nullif(trim(coalesce(p_motif, '')), '') is null then raise exception 'Indiquez le motif'; end if;
  insert into caisse_mouvements (session_id, restaurant_id, sens, montant, motif, created_by)
  values (p_session, s.restaurant_id, p_sens, p_montant, trim(p_motif), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.mouvement_caisse(uuid, text, integer, text) to authenticated;

-- 5. Encaisser une vente ---------------------------------------------------------------
-- p_vente : {
--   id, restaurant_id, session_id, sur_place, table_nom, mode_paiement ('cash'|'mobile_money'),
--   especes_recues, remise, envoyer_cuisine, telephone, nom, note, cree_le,
--   lignes: [{ menu_item_id, variante, quantite, offert }]
-- }
create or replace function public.encaisser_vente(p_vente jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_comptoir constant uuid := '98d20a88-56cb-48ae-8c2f-188f151914e1';
  v_id       uuid := (p_vente->>'id')::uuid;
  v_resto    uuid := (p_vente->>'restaurant_id')::uuid;
  v_session  uuid := nullif(p_vente->>'session_id', '')::uuid;
  v_mode     text := coalesce(p_vente->>'mode_paiement', 'cash');
  v_cree     timestamptz;
  v_fiche    uuid;
  v_sous     integer := 0;
  v_remise   integer;
  v_total    integer;
  v_notes    text;
  l          jsonb;
  m          menu_items%rowtype;
  v_prix     integer;
  v_qte      integer;
  v_var      text;
  v_offert   boolean;
  v_lignes   jsonb := '[]'::jsonb;
begin
  if v_id is null or v_resto is null then raise exception 'Vente incomplète'; end if;
  if not (owns_restaurant(v_resto) or is_admin()) then raise exception 'Non autorisé'; end if;

  -- Déjà reçue (renvoi après une coupure) : rien à refaire
  if exists (select 1 from orders where id = v_id) then return v_id; end if;

  if v_mode not in ('cash', 'mobile_money') then raise exception 'Mode de paiement invalide'; end if;
  if v_session is not null and not exists (select 1 from caisse_sessions where id = v_session and restaurant_id = v_resto) then
    v_session := null;
  end if;

  -- Prix relus dans le menu du restaurant
  for l in select * from jsonb_array_elements(coalesce(p_vente->'lignes', '[]'::jsonb)) loop
    select * into m from menu_items where id = (l->>'menu_item_id')::uuid and restaurant_id = v_resto;
    if not found then raise exception 'Un article n''existe plus dans le menu'; end if;
    v_qte := greatest(coalesce((l->>'quantite')::int, 1), 1);
    v_var := nullif(trim(coalesce(l->>'variante', '')), '');
    v_offert := coalesce((l->>'offert')::boolean, false);
    v_prix := m.prix;
    if v_var is not null then
      select (x->>'prix')::int into v_prix
        from jsonb_array_elements(coalesce(m.variantes::jsonb, '[]'::jsonb)) x
       where x->>'nom' = v_var limit 1;
      if v_prix is null then raise exception 'Taille « % » introuvable pour %', v_var, m.nom; end if;
    end if;
    if v_offert then v_prix := 0; end if;
    v_sous := v_sous + v_prix * v_qte;
    v_lignes := v_lignes || jsonb_build_object('menu_item_id', m.id, 'quantite', v_qte, 'prix', v_prix, 'variante', v_var, 'offert', v_offert);
  end loop;
  if jsonb_array_length(v_lignes) = 0 then raise exception 'Le ticket est vide'; end if;

  v_remise := least(greatest(coalesce((p_vente->>'remise')::int, 0), 0), v_sous);
  v_total  := v_sous - v_remise;

  -- Heure réelle de la vente (vente faite hors ligne puis envoyée plus tard), jamais dans le futur
  v_cree := least(coalesce(nullif(p_vente->>'cree_le', '')::timestamptz, now()), now());
  if v_cree < now() - interval '7 days' then v_cree := now(); end if;

  -- Client identifié par son téléphone : carte de fidélité
  if nullif(trim(coalesce(p_vente->>'telephone', '')), '') is not null then
    begin
      v_fiche := fiche_par_telephone(v_resto, p_vente->>'telephone', p_vente->>'nom');
    exception when others then
      v_fiche := null;   -- numéro mal saisi : la vente passe quand même
    end;
  end if;

  v_notes := concat_ws(' · ',
    'Caisse',
    case when coalesce((p_vente->>'sur_place')::boolean, false) then 'Sur place' else 'À emporter' end,
    case when nullif(trim(coalesce(p_vente->>'table_nom', '')), '') is not null then 'Table ' || trim(p_vente->>'table_nom') end,
    nullif(trim(coalesce(p_vente->>'nom', '')), ''),
    nullif(trim(coalesce(p_vente->>'note', '')), ''));

  insert into orders (
    id, client_id, restaurant_id, type, statut, montant_total, frais_livraison, commission,
    mode_paiement, notes, fiche_client_id, caisse_session_id, sur_place, table_nom,
    remise_caisse, especes_recues, created_at
  ) values (
    v_id, v_comptoir, v_resto, 'retrait',
    case when coalesce((p_vente->>'envoyer_cuisine')::boolean, true) then 'acceptée' else 'livrée' end,
    v_total, 0, 0, v_mode, v_notes, v_fiche, v_session,
    coalesce((p_vente->>'sur_place')::boolean, false),
    nullif(trim(coalesce(p_vente->>'table_nom', '')), ''),
    nullif(v_remise, 0),
    case when v_mode = 'cash' then nullif((p_vente->>'especes_recues')::int, 0) end,
    v_cree
  );

  -- Les lignes : le stock se déduit à l'insertion (déclencheur stock_article_comptoir)
  insert into order_items (order_id, menu_item_id, quantite, prix_unitaire, sous_total, variante, offert)
  select v_id, (x->>'menu_item_id')::uuid, (x->>'quantite')::int, (x->>'prix')::int,
         (x->>'prix')::int * (x->>'quantite')::int, x->>'variante', (x->>'offert')::boolean
    from jsonb_array_elements(v_lignes) x;

  -- Ancien compteur simple « quantité en stock » des articles, s'il est suivi
  for l in select * from jsonb_array_elements(v_lignes) loop
    begin
      perform decrementer_stock((l->>'menu_item_id')::uuid, (l->>'quantite')::int);
    exception when others then null;
    end;
  end loop;

  return v_id;
end;
$$;
grant execute on function public.encaisser_vente(jsonb) to authenticated;

-- 6. Annuler une vente de caisse (motif obligatoire) ---------------------------------
-- Le stock est rendu et le tampon de fidélité retiré par les déclencheurs existants.
create or replace function public.annuler_vente_caisse(p_order uuid, p_motif text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'Vente introuvable'; end if;
  if not (owns_restaurant(o.restaurant_id) or is_admin()) then raise exception 'Non autorisé'; end if;
  if o.caisse_session_id is null then raise exception 'Ce n''est pas une vente de caisse'; end if;
  if o.statut = 'annulée' then return; end if;
  if nullif(trim(coalesce(p_motif, '')), '') is null then raise exception 'Indiquez pourquoi vous annulez'; end if;
  if exists (select 1 from caisse_sessions where id = o.caisse_session_id and statut = 'fermee') then
    raise exception 'Cette caisse est déjà fermée : la vente ne peut plus être annulée';
  end if;
  update orders set statut = 'annulée', motif_refus = trim(p_motif) where id = p_order;
end;
$$;
grant execute on function public.annuler_vente_caisse(uuid, text) to authenticated;

-- 7. Droits ------------------------------------------------------------------------------
alter table public.caisse_sessions   enable row level security;
alter table public.caisse_mouvements enable row level security;

drop policy if exists caisse_sessions_lecture on public.caisse_sessions;
create policy caisse_sessions_lecture on public.caisse_sessions for select to authenticated
  using (owns_restaurant(restaurant_id) or is_admin());
drop policy if exists caisse_mouvements_lecture on public.caisse_mouvements;
create policy caisse_mouvements_lecture on public.caisse_mouvements for select to authenticated
  using (owns_restaurant(restaurant_id) or is_admin());

-- Tout passe par les fonctions ci-dessus : chaque chiffre de caisse garde sa trace
revoke all on public.caisse_sessions, public.caisse_mouvements from anon, authenticated;
grant select on public.caisse_sessions, public.caisse_mouvements to authenticated;

-- Vérification
select count(*) as caisses from caisse_sessions;
