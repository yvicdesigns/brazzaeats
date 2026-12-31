-- Les numéros de téléphone et usernames n'étaient lisibles par tous (sans
-- connexion) que pour permettre la connexion par username. Elle passe
-- désormais par la fonction serveur connexion-username.

drop policy if exists "anon_read_profiles" on public.profiles;
revoke select (telephone, username) on public.profiles from anon;
revoke insert, update, delete, truncate, references, trigger on public.profiles from anon;

-- Vérification « username déjà pris » à l'inscription : ne renvoie plus le
-- numéro, seulement 'pris' (les anciennes versions testent juste si c'est vide).
create or replace function public.resoudre_username(p_username text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select 'pris'::text from profiles where lower(username) = lower(trim(p_username)) limit 1;
$$;
