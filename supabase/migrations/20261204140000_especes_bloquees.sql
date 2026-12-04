-- Client qui a refusé une commande sans raison : il n'a plus droit aux espèces en livraison
-- (décision du porteur du projet, 4 décembre 2026). Le livreur avance le prix des plats au
-- restaurant ; un refus à la porte est une perte pour Zando. Seule l'administration pose ou
-- lève ce blocage.
alter table public.profiles
  add column if not exists especes_bloquees boolean not null default false;

-- Le client ne peut pas lever lui-même le blocage (même protection que rôle / solde / points / actif).
create or replace function public.proteger_colonnes_profil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') or is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.role is distinct from 'client' then
      raise exception 'Inscription autorisée uniquement en tant que client';
    end if;
    new.solde := 0;
    new.points_fidelite := 0;
    new.actif := true;
    new.especes_bloquees := false;
  else
    if new.role is distinct from old.role
       or new.solde is distinct from old.solde
       or new.points_fidelite is distinct from old.points_fidelite
       or new.actif is distinct from old.actif
       or new.especes_bloquees is distinct from old.especes_bloquees then
      raise exception 'Modification non autorisée de colonnes protégées';
    end if;
  end if;
  return new;
end;
$$;

-- Le blocage est vérifié par la base, pas seulement par l'écran de commande.
create or replace function public.refuser_especes_si_bloquees()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'livraison' and new.mode_paiement = 'cash'
     and exists (select 1 from profiles where id = new.client_id and especes_bloquees) then
    raise exception 'Le paiement en espèces n''est plus disponible pour ce compte : payez par Mobile Money.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_refuser_especes_si_bloquees on public.orders;
create trigger trg_refuser_especes_si_bloquees
  before insert on public.orders
  for each row execute function public.refuser_especes_si_bloquees();
