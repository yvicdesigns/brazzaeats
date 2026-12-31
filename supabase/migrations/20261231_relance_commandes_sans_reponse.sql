-- Commande sans réponse : 3 minutes après son arrivée, si le restaurant ne l'a ni acceptée ni
-- refusée, on relance le restaurant et on prévient les admins (avec le numéro à appeler).
-- Une seule relance par commande (relance_envoyee_at).
alter table public.orders add column if not exists relance_envoyee_at timestamptz;

create or replace function public.relancer_commandes_sans_reponse()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c record;
  cle text;
  admins jsonb;
begin
  select decrypted_secret into cle from vault.decrypted_secrets where name = 'service_role_key';
  select jsonb_agg(id) into admins from profiles where role = 'admin';

  for c in
    select o.id, r.owner_id, r.nom, coalesce(p.telephone, '') as tel
    from orders o
    join restaurants r on r.id = o.restaurant_id
    left join profiles p on p.id = r.owner_id
    where o.statut = 'en_attente'
      and o.relance_envoyee_at is null
      and o.created_at < now() - interval '3 minutes'
      and o.created_at > now() - interval '2 hours'
  loop
    update orders set relance_envoyee_at = now() where id = c.id;

    if c.owner_id is not null then
      perform net.http_post(
        url := 'https://oecjihnwisuieriswcvh.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cle),
        body := jsonb_build_object(
          'user_ids', jsonb_build_array(c.owner_id),
          'title', 'Zandofood — Commande en attente ⏰',
          'body', 'Un client attend votre réponse depuis 3 minutes. Acceptez ou refusez la commande.',
          'data', jsonb_build_object('route', '/restaurant/commandes')
        )
      );
    end if;

    if admins is not null then
      perform net.http_post(
        url := 'https://oecjihnwisuieriswcvh.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cle),
        body := jsonb_build_object(
          'user_ids', admins,
          'title', 'Zandofood — ' || c.nom || ' ne répond pas',
          'body', 'Commande sans réponse depuis 3 minutes.' || case when c.tel <> '' then ' Appelez le ' || c.tel || '.' else '' end,
          'data', jsonb_build_object('route', '/admin/commandes')
        )
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.relancer_commandes_sans_reponse() from public, anon, authenticated;

select cron.unschedule('relancer_commandes_sans_reponse')
where exists (select 1 from cron.job where jobname = 'relancer_commandes_sans_reponse');
select cron.schedule('relancer_commandes_sans_reponse', '* * * * *', 'select public.relancer_commandes_sans_reponse()');
