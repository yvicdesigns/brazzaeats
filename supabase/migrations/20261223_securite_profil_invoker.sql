-- Correctif de sécurité : la migration du 4 décembre (especes_bloquees) a recréé
-- proteger_colonnes_profil en SECURITY DEFINER. Dans ce mode, current_user vaut le
-- propriétaire de la fonction, donc le contrôle laissait tout passer : un client pouvait
-- se donner le rôle admin ou modifier son solde. Le contrôle doit voir l'appelant réel.
alter function public.proteger_colonnes_profil() security invoker;

-- Vérification : doit renvoyer false (= SECURITY INVOKER)
select proname, prosecdef as security_definer
  from pg_proc where proname = 'proteger_colonnes_profil';
