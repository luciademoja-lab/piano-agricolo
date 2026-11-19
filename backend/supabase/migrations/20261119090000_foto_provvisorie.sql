-- Foto provvisorie (Wikimedia Commons) per i quattro funghi che non ne avevano.
-- Black Pearl: non esiste una foto libera dell'ibrido, si usa quella di una specie affine finché non fotografo il kit.
with p(id, f, credit) as (values
 ('hericium','Hericium_erinaceus_111154015.jpg','Wikimedia Commons'),
 ('pleurotus-djamor','20210628_Pleurotus_djamor_3.jpg','Wikimedia Commons'),
 ('pleurotus-citrinopileatus','Pleurotus_citrinopileatus_Singer_795910.jpg','Kerry Givens, CC BY-SA 3.0'),
 ('black-pearl','Gewone_oesterzwam_(Pleurotus_ostreatus)_25-12-2020_(d.j.b.)_02.jpg','Wikimedia Commons · foto di una specie affine'))
update public.varieties v set data = jsonb_set(v.data, '{photo}', jsonb_build_object(
  'url','https://commons.wikimedia.org/wiki/Special:FilePath/'||p.f||'?width=800',
  'page','https://commons.wikimedia.org/wiki/File:'||p.f,
  'credit',p.credit))
from p where v.id = p.id;
