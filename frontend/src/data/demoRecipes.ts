// Demo e test: poche ricette di esempio. Quelle vere stanno nel database (tabella recipes),
// non in questo repository, e le legge solo chi ne ha diritto.
import type { RecipeData, Tier } from '../lib/books';

export type SeedRecipe = RecipeData & { id: string; varietyId: string; position: number; tier: Tier; inGeneral: boolean };

const r = (varietyId: string, position: number, tier: Tier, inGeneral: boolean, minutes: number, title: string, intro: string, ingredients: string[], steps: string[], tip: string): SeedRecipe =>
  ({ id: `${varietyId}-${position}`, varietyId, position, tier, inGeneral, minutes, serves: 2, title, intro, ingredients, steps, tip });

export const DEMO_RECIPES: SeedRecipe[] = [
  r('pioppino', 1, 'rapida', true, 15, 'Pioppini trifolati al limone e prezzemolo', 'Il modo più semplice di sentire il gambo croccante.',
    ['250 g di pioppini a mazzetti', '2 cucchiai di olio extravergine', '1 spicchio di aglio', 'scorza di mezzo limone', 'prezzemolo, sale, pepe'],
    ["Scalda l'olio con l'aglio schiacciato in una padella larga.", 'Aggiungi i pioppini e cuocili a fuoco alto per 6–7 minuti, senza coprire.', 'Sala alla fine, profuma con scorza di limone e prezzemolo e servi subito.'],
    'Padella larga e fuoco alto: i funghi devono arrostire, non bollire nella loro acqua.'),
  r('pioppino', 2, 'media', false, 40, 'Risotto ai pioppini mantecato con crema di anacardi', 'Cremoso senza latticini.',
    ['200 g di pioppini', '160 g di riso carnaroli', '1 scalogno', '700 ml di brodo vegetale caldo', '40 g di anacardi ammollati', 'olio extravergine, vino bianco, sale'],
    ["Frulla gli anacardi con 80 ml di acqua fino a una crema liscia.", "Rosola i pioppini in padella con un filo d'olio, a fuoco alto, e tienili da parte.", 'Tosta il riso con lo scalogno tritato, sfuma con il vino e porta a cottura con il brodo.', 'Fuori dal fuoco manteca con la crema di anacardi e unisci i pioppini.'],
    'Tieni qualche pioppino intero per il piatto.'),
  r('pioppino', 3, 'lunga', false, 90, 'Ragù bianco di pioppini con polenta morbida', 'Un piatto da domenica.',
    ['400 g di pioppini', '1 carota, 1 costa di sedano, 1 cipolla', '100 ml di vino bianco', '300 ml di brodo vegetale', '150 g di farina di mais', 'olio extravergine, alloro, sale'],
    ['Trita finemente le verdure e falle appassire per 10 minuti.', 'Unisci i pioppini tagliati a pezzetti e rosola per 10 minuti.', 'Sfuma con il vino, aggiungi brodo e alloro e cuoci piano per 45 minuti.', 'Cuoci la polenta e servila morbida con il ragù sopra.'],
    'Il giorno dopo è ancora più buono.'),
  r('cardoncello', 1, 'rapida', true, 20, 'Cardoncelli alla piastra con olio al rosmarino', 'A fette spesse, come una bistecca.',
    ['300 g di cardoncelli', '3 cucchiai di olio extravergine', '1 rametto di rosmarino', 'sale in fiocchi, pepe'],
    ['Taglia i cardoncelli a fette di un centimetro, per il lungo.', 'Cuocili sulla piastra rovente 4 minuti per lato, finché sono ben dorati.', "Condisci con l'olio scaldato con il rosmarino, sale e pepe."],
    'Non salarli prima: perderebbero acqua e non si dorerebbero.'),
];
