-- Keyzzeria sur Zandofood : fiche du restaurant + menu complet, repris de la base Keyzzeria
-- (décembre 2026). À lancer APRÈS avoir créé le restaurant « Keyzzeria » depuis l'admin
-- (Restaurants → Créer), qui crée aussi son compte de connexion.
-- Les emballages (cartons, sachets) ne sont pas repris : ce ne sont pas des plats.
do $$
declare
  r uuid;
  c uuid;
begin
  select id into r from restaurants where nom ilike 'key%zzeria%' limit 1;
  if r is null then
    raise exception 'Restaurant Keyzzeria introuvable : créez-le d''abord depuis l''admin (Restaurants → Créer)';
  end if;

  update restaurants set
    nom = 'Keyzzeria',
    description = 'Pizzas, grillades, salades et cocktails à Poto-Poto. Ouvert tous les jours de 11 h à 23 h.',
    adresse = 'Avenue Amilcar Cabral, Poto-Poto, Brazzaville',
    ville = 'Brazzaville',
    latitude = -4.276, longitude = 15.2841,
    categorie = 'Fast Food',
    logo_url = 'https://keyzzeria.keys-eatingroup.com/logo-keyzzeria.png',
    photo_couverture_url = 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/carnivore.jpg',
    horaires = '{"lundi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "mardi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "mercredi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "jeudi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "vendredi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "samedi": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}, "dimanche": {"ferme": false, "ouverture": "11:00", "fermeture": "23:00"}}'::jsonb,
    mtn_momo_numero = '065134458',
    airtel_money_numero = '055525527'
  where id = r;

  -- Repart d'un menu vide (au cas où le script serait relancé)
  delete from menu_items m where m.restaurant_id = r
    and not exists (select 1 from order_items oi where oi.menu_item_id = m.id);
  delete from menu_categories mc where mc.restaurant_id = r
    and not exists (select 1 from menu_items m where m.categorie_id = mc.id);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Nos entrées', 0, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'La Soupe Roco', 'Velouté de tomates et crevettes.', 7500, null, null, true, 15),
    (r, c, 'Crispy Chicken', '4 morceaux de poulet croustillant, sauce smoky honey mayo. Servi avec manioc ou pain.', 6000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/crispy-chicken.jpg', '[{"nom": "Classique + Manioc", "prix": 6000}, {"nom": "Classique + Pain", "prix": 6000}, {"nom": "Pimente + Manioc", "prix": 6000}, {"nom": "Pimente + Pain", "prix": 6000}]'::jsonb, true, 15),
    (r, c, 'Le Triangle A', 'Sandwich grillé jambon-fromage, coupé en triangles. 2 pièces.', 6500, null, null, true, 15);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Salades', 1, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Salade Pollo', 'Poulet grillé et légumes frais. Servie avec du pain.', 6500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/salade-pollo.jpg', null, true, 10),
    (r, c, 'Salade Congolaise', 'Macédoine de légumes, saucisson, œuf et sauce mayonnaise. Servie avec du pain.', 5500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/salade-congolaise.jpg', null, true, 10),
    (r, c, 'Salade au thon', 'Thon, pommes de terre, haricots verts, œuf et crudités. Servie avec du pain.', 8000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/salade-thon.jpg', null, true, 10);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Nos pizzas', 2, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Jambonita', 'Jambon, tomate, fromage.', 8000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/jambonita.jpg', null, true, 20),
    (r, c, 'Margherita', 'Tomate, mozzarella.', 6000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/margherita.jpg', null, true, 20),
    (r, c, 'Pollo Pongo', 'Poulet, crème, champignons, oignons.', 7500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/pollo-pongo.jpg', null, true, 20),
    (r, c, 'La Marine', 'Crevettes, tomate, oignons, sauce relevée.', 12000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/la-marine.jpg', null, true, 20),
    (r, c, 'Carnivore', 'Bœuf haché, lardons, poulet, pepperoni.', 14000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/carnivore.jpg', null, true, 20),
    (r, c, 'Végétale', 'Légumes, olives, mozzarella, sauce blanche.', 7000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/vegetale.jpg', null, true, 20),
    (r, c, '4 Fromaggi', 'Chèvre, emmental, cheddar, mozzarella.', 9500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/4-fromaggi.jpg', null, true, 20),
    (r, c, 'Bombe picante', null, 9000, null, null, true, 20),
    (r, c, 'Américaine', null, 10000, null, null, true, 20);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Grillades', 3, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Brochettes de bœuf', '2 brochettes de bœuf (4 morceaux par pique). Servies avec manioc ou pain.', 4500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/brochettes.jpg', '[{"nom": "Manioc", "prix": 4500}, {"nom": "Pain", "prix": 4500}]'::jsonb, true, 25),
    (r, c, 'Poulet mayo', 'Demi-poulet ou poulet entier. Servi avec manioc ou pain.', 7000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/poulet-mayo.jpg', '[{"nom": "Demi + Manioc", "prix": 7000}, {"nom": "Demi + Pain", "prix": 7000}, {"nom": "Entier + Manioc", "prix": 13000}, {"nom": "Entier + Pain", "prix": 13000}]'::jsonb, true, 25),
    (r, c, 'Ailes de poulet braisées', '5 ailes de poulet braisées. Servies avec manioc ou pain.', 6000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/ailes-braisees.jpg', '[{"nom": "Manioc", "prix": 6000}, {"nom": "Pain", "prix": 6000}]'::jsonb, true, 25),
    (r, c, 'Brochettes de poisson', 'Servies avec manioc ou pain.', 5500, null, '[{"nom": "Manioc", "prix": 5500}, {"nom": "Pain", "prix": 5500}]'::jsonb, true, 25);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Accompagnements', 4, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Riz', null, 1500, null, null, true, 10),
    (r, c, 'Bananes frites', null, 1500, null, null, true, 10),
    (r, c, 'Frites fines', null, 2000, null, null, true, 10),
    (r, c, 'Manioc', null, 500, null, null, true, 10),
    (r, c, 'Pain', null, 500, null, null, true, 10);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Nos spécials', 5, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'La Géante', '55 cm : deux garnitures au choix, moitié-moitié.', 25000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/la-geante.jpg', null, true, 25),
    (r, c, 'La Bombe Picante', '35 cm : bœuf épicé, piment, sauces.', 9000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/la-bombe-picante.jpg', null, true, 25);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Desserts', 6, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Glace artisanale', 'Parfums : vanille, chocolat, douce fraise, sorbet coco antillais.', 1500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/glace-v2.jpg', '[{"nom": "1 boule", "prix": 1500}, {"nom": "2 boules", "prix": 2500}, {"nom": "3 boules", "prix": 3500}, {"nom": "4 boules", "prix": 4500}]'::jsonb, true, 5);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons soft', 7, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Bissap', '500 ml.', 2000, null, null, true, 2),
    (r, c, 'Gingembre', '500 ml.', 2000, null, null, true, 2),
    (r, c, 'Jus Ceres 1 L', 'Brique de 1 L.', 3500, null, null, true, 2),
    (r, c, 'Eau Cristal 0,6 L (moyenne bouteille)', 'Eau minérale naturelle, bien fraîche.', 500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-eau-minerale-v2.jpg', null, true, 2),
    (r, c, 'Eau Mayo 0,6 L (moyenne bouteille)', 'Eau de source, calcium et magnésium.', 500, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-eau-mayo-v2.jpg', null, true, 2);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Cocktails', 8, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Mojito', 'Menthe, boisson petillante, sirop, rhum', 6000, null, '[{"nom": "Avec alcool", "prix": 6000}, {"nom": "Sans alcool", "prix": 5000}]'::jsonb, true, 2),
    (r, c, 'Pina Colada', 'Lait de coco, ananas, sirop, rhum', 6000, null, '[{"nom": "Avec alcool", "prix": 6000}, {"nom": "Sans alcool", "prix": 5000}]'::jsonb, true, 2),
    (r, c, 'Hibis''Kong', 'Jus d hibiscus, citron, rhum, grenadine', 6000, null, '[{"nom": "Avec alcool", "prix": 6000}, {"nom": "Sans alcool", "prix": 5000}]'::jsonb, true, 2);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons chaudes', 9, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Chocolat chaud', 'Chocolat onctueux, servi bien chaud.', 2000, null, null, true, 2),
    (r, c, 'Café chaud', 'Café chaud, pour bien finir le repas.', 2000, null, null, true, 2),
    (r, c, 'Thé chaud', 'Thé chaud, doux et parfumé.', 1500, null, null, true, 2);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Vins & spiritueux', 10, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Pinta Negra Rouge', 'Vin rouge de Lisbonne, Portugal. 75 cl, 13,5 %.', 10000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-pinta-negra.jpg', null, true, 2),
    (r, c, 'Pinta Negra Blanc', null, 10000, null, null, true, 2),
    (r, c, 'Pinta Blanc Mousseux', null, 10000, null, null, true, 2),
    (r, c, 'Pinta Negra Sparkling Wine', null, 25000, null, null, true, 2);

  insert into menu_categories (restaurant_id, nom, ordre, visible) values (r, 'Boissons locales', 11, true) returning id into c;
  insert into menu_items (restaurant_id, categorie_id, nom, description, prix, image_url, variantes, disponible, temps_preparation) values
    (r, c, 'Coca', 'Canette 33 cl, la saveur originale.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-coca-v2.jpg', null, true, 2),
    (r, c, 'Fanta', 'Soda pétillant à l''orange, canette.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-fanta-v2.jpg', null, true, 2),
    (r, c, 'Sprite', 'Soda citron-citron vert, canette.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-sprite-v2.jpg', null, true, 2),
    (r, c, 'Orangina', 'Soda à l''orange, et sa pulpe ! Canette.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-orangina-v2.jpg', null, true, 2),
    (r, c, 'Beaufort (petit modèle)', 'Bière blonde légère, 33 cl, 4,6 %.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-beaufort-v2.jpg', null, true, 2),
    (r, c, 'Castel (petit modèle)', 'Bière blonde premium, 33 cl, 5,2 %.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-castel-v2.jpg', null, true, 2),
    (r, c, '33 Export (petit modèle)', 'Bière blonde, 33 cl, 4,6 %.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-33-v2.jpg', null, true, 2),
    (r, c, 'Heineken (bouteille)', 'Bière blonde pur malt, en bouteille.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-heineken.jpg', null, true, 2),
    (r, c, 'Bavaria Apple (petit modèle)', 'Boisson maltée à la pomme, sans alcool, 25 cl.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-bavaria-apple.jpg', null, true, 2),
    (r, c, 'Bavaria Strawberry (petit modèle)', 'Boisson maltée à la fraise, sans alcool, 25 cl.', 1000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-bavaria-strawberry.jpg', null, true, 2),
    (r, c, 'Savanna', 'Cidre de pomme sec, en bouteille.', 2000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-savanna-v2.jpg', null, true, 2),
    (r, c, 'Vody', 'Vodka et boisson énergisante, 17 cl, 18 %.', 2000, 'https://clpcqvegdnhesupoweov.supabase.co/storage/v1/object/public/menu-media/studio/boisson-vody-v2.jpg', null, true, 2);

end $$;

-- Vérification
select mc.ordre, mc.nom, count(m.id) as plats, count(m.image_url) as avec_photo
  from menu_categories mc join restaurants r on r.id = mc.restaurant_id
  left join menu_items m on m.categorie_id = mc.id
 where r.nom = 'Keyzzeria'
 group by mc.id order by mc.ordre;
