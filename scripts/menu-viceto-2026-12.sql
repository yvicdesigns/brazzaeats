-- Remplace tout le menu du Viceto par le vrai menu confirmé par le client (décembre 2026).
-- Les anciens plats présents dans d'anciennes commandes sont masqués (historique conservé),
-- tous les autres sont supprimés. Tout se fait en une fois : si une étape échoue, rien ne change.
do $$
declare
  r   uuid := '1dba9c99-e97c-4c1e-9c97-6ea7f0af8486'; -- Le Viceto
  arc uuid;
  c   uuid;
  o   int := 0;
begin
  -- 1. Ancien menu : supprimer ce qui n'a jamais été commandé, masquer le reste
  delete from menu_items m
   where m.restaurant_id = r
     and not exists (select 1 from order_items oi where oi.menu_item_id = m.id);

  insert into menu_categories (restaurant_id, nom, ordre, visible)
  values (r, 'Ancien menu (masqué)', 999, false) returning id into arc;

  update menu_items set categorie_id = arc, disponible = false where restaurant_id = r;

  delete from menu_categories mc
   where mc.restaurant_id = r and mc.id <> arc
     and not exists (select 1 from menu_items m where m.categorie_id = mc.id);

  -- 2. Nouveau menu
  -- Pour commencer — Entrées
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Entrées', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Mini club Viceto', 'Mini clubs au choix : poulet, jambon-fromage ou thon.', 2500, true, 10),
    (r, c, 'Mini brochettes de poulet', 'Poulet mariné, grillé et servi avec sauce maison.', 3000, true, 15),
    (r, c, 'Bruschetta Viceto', 'Tomate fraîche, fromage, basilic et pain grillé.', 2500, true, 10);

  -- Pour commencer — Mixtes
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Mixtes', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Le Trio Viceto', 'Mini club, bruschetta et mini brochette de poulet.', 4500, true, 15),
    (r, c, 'Mini club & frites maison', '3 mini clubs accompagnés de frites maison.', 3500, true, 15),
    (r, c, 'Samoussas Viceto', '4 pièces au choix : viande ou poulet, sauce maison.', 2500, true, 10);

  -- Classiques africains — Thiéboudiennes
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Thiéboudiennes', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Thiep', 'Riz, servi avec du poulet et banane frite.', 2500, true, 20),
    (r, c, 'Big Thiep', 'Riz, légumes (chou, aubergine, carotte et patate), poulet, poisson ou viande, banane frite et une boisson naturelle.', 3000, true, 20),
    (r, c, 'Double Big Thiep', 'Riz, légumes (chou, aubergine, carotte et patate), poulet, poisson ou viande, banane frite, boisson naturelle et une entrée.', 7000, true, 25);

  -- Classiques africains — Autres spécialités
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Spécialités africaines', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Poulet Yassa', 'Poulet doux mariné au citron, oignons et moutarde, servi avec riz blanc.', 4000, true, 25),
    (r, c, 'Poulet Mayo', 'Poulet mariné puis braisé dans une sauce mayo épicée, servi avec manioc.', 6000, true, 25),
    (r, c, 'Ragoût de bœuf', 'Bœuf mijoté aux légumes (chou, aubergine, haricot vert, carotte) et épices, servi avec pomme de terre.', 6000, true, 25),
    (r, c, 'Mafé', 'Viande mijotée dans une sauce onctueuse à la pâte d''arachide, parfumée aux épices, servie avec accompagnement.', 5000, true, 25);

  -- Braises & viandes — Braise
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Braise', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Cuisse braisée', 'Cuisse de poulet marinée aux épices Le Viceto et sauce, avec salade, servie avec manioc.', 3500, true, 25),
    (r, c, 'Côte pimentée', 'Côte de bœuf grillée, marinade épicée, avec salade.', 3000, true, 25),
    (r, c, 'Poisson braisé', 'Poisson entier, marinade maison et citron, avec salade, servi avec manioc.', 3500, true, 30),
    (r, c, 'Brochette ailes de poulet', 'Ailes marinées et grillées à la braise, avec salade et sauce.', 3500, true, 25),
    (r, c, 'Brochette de viande', 'Bœuf mariné aux épices, grillé à la braise, avec salade, servi avec manioc.', 4000, true, 25),
    (r, c, 'Demi poulet doux', 'Poulet mariné aux épices Le Viceto et sauce, avec salade.', 4500, true, 30);

  -- Braises & viandes — Les viandes
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Viandes', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Saucisse de Toulouse', 'Saucisses grillées, servies avec frites gourmandes et salade.', 4000, true, 20),
    (r, c, 'Frites garnies', 'Frites croustillantes garnies de viande hachée et fromage, sauce, crème, parsemées d''herbes fraîches.', 4000, true, 15);

  -- Pâtes & salades — Pâtes
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Pâtes', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Penne à la viande', 'Penne fondantes accompagnées de viande sautée dans une sauce savoureuse et parfumée.', 4000, true, 15),
    (r, c, 'Penne au poulet', 'Penne fondantes accompagnées de poulet sauté dans une sauce savoureuse et parfumée.', 3000, true, 15),
    (r, c, 'Spaghetti à la viande ou au poulet', 'Spaghetti, viande ou poulet et sauce maison, avec boisson naturelle.', 3000, true, 15);

  -- Pâtes & salades — Salades
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Salades', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Niçoise', 'Salade, thon, œuf, tomates, haricots verts et olives.', 4000, true, 10),
    (r, c, 'Avocat & thon', 'Avocat frais, thon, tomates et oignons rouges.', 3500, true, 10),
    (r, c, 'César', 'Poulet, laitue, parmesan, croûtons et sauce César.', 5000, true, 15);

  -- Douceurs & accompagnements — Accompagnements
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Accompagnements', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Riz', 'Marron, curry ou blanc.', 1000, true, 10),
    (r, c, 'Saka-saka', 'Feuilles de manioc et poisson frais mijotés avec des aromates et une sauce savoureuse.', 1500, true, 10),
    (r, c, 'Frite', 'Pommes de terre frites et croustillantes.', 2000, true, 10),
    (r, c, 'Banane', 'Banane frite ou vapeur.', 1000, true, 10),
    (r, c, 'Cantonais', 'Riz, saucisse, œufs et macédoine.', 2500, true, 15);

  -- Douceurs & accompagnements — Desserts
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Desserts', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Fondant au chocolat', 'Cœur coulant, accompagné d''une glace vanille.', 1500, true, 10),
    (r, c, 'Salade de fruits frais', 'Fruits de saison et touche de menthe.', 1500, true, 5),
    (r, c, 'Tiramisu exotique', 'Ananas rôti, mascarpone à la vanille et touche exotique.', 2000, true, 5);

  -- Boissons — Locales
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons locales', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Jus', 'Au choix : Coca, Fanta, Pulp, Orangina, Grenadine, Bavaria, 3XL.', 1000, true, 2),
    (r, c, 'Bière locale', 'Au choix : Primus, Ngok, Turbo King, Castel Beer, Beaufort, 33 Export, Doppel Munich, Heineken. Castel grand modèle : 1 500 F.', 1000, true, 2),
    (r, c, 'Eau minérale (petit modèle)', 'Bouteille petit modèle.', 500, true, 2),
    (r, c, 'Eau minérale (grand modèle)', 'Bouteille grand modèle.', 1500, true, 2);

  -- Boissons — Internationales
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons importées', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Bière importée', 'Au choix : Corona, Desperados, Guinness, 1664, Savanna, Vody, Cuca, Red Bull.', 2000, true, 2),
    (r, c, 'Cérès (carton)', 'Jus en carton Cérès.', 2500, true, 2),
    (r, c, 'Jus en carton mangue ou pomme', 'Au choix : mangue ou pomme.', 2000, true, 2);

  -- Boissons — Naturelles
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons naturelles', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Bissap ou gingembre', 'Boisson naturelle maison, au choix.', 1000, true, 2),
    (r, c, 'Orange ou ananas', 'Jus naturel, au choix.', 1500, true, 5),
    (r, c, 'Mangue ou passion', 'Jus naturel, au choix.', 2000, true, 5),
    (r, c, 'Tamarin ou pastèque', 'Jus naturel, au choix.', 2000, true, 5);

  -- Boissons — Pour enfants
  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Pour enfants', o, true) returning id into c; o := o + 1;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, disponible, temps_preparation) values
    (r, c, 'Boisson enfant', 'Au choix : jus Zen, Perla, mini grenadine, Orangina petit modèle.', 500, true, 2);
end $$;

-- Vérification : catégories et nombre de plats du nouveau menu
select mc.ordre, mc.nom, mc.visible, count(m.id) as plats
  from menu_categories mc left join menu_items m on m.categorie_id = mc.id
 where mc.restaurant_id = '1dba9c99-e97c-4c1e-9c97-6ea7f0af8486'
 group by mc.id order by mc.ordre;
