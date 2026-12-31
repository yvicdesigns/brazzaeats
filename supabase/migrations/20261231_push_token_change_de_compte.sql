-- Un appareil (jeton push) suit le compte qui s'y connecte en dernier. Avant, si le téléphone
-- avait servi à un autre compte, l'enregistrement (upsert sur token) était refusé par les règles
-- d'accès et les notifications continuaient de partir vers l'ancien compte.
-- Avant chaque enregistrement, on efface donc l'ancienne ligne du même jeton si elle appartient
-- à un autre compte. Un jeton push n'est connu que de l'appareil qui l'a reçu.
drop policy if exists "push_tokens: reprise par le compte connecté" on public.push_tokens;

create or replace function public.push_token_reprendre()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from push_tokens where token = new.token and user_id is distinct from new.user_id;
  return new;
end;
$$;
revoke all on function public.push_token_reprendre() from public, anon, authenticated;

drop trigger if exists push_token_reprendre on public.push_tokens;
create trigger push_token_reprendre
  before insert on public.push_tokens
  for each row execute function public.push_token_reprendre();
