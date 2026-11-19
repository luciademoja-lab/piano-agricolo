// I libri di ricette: quello generale per chi si iscrive (una ricetta per fungo) e uno per ogni
// fungo, con almeno 7 ricette (3 rapide, 2 medie, 2 lunghe), per chi lo ha preordinato.
// Le ricette stanno nel database (tabella recipes), non in questo repository: qui ci sono solo
// la forma dei dati e le regole. Tutte le ricette sono vegane e con i funghi sempre ben cotti.
import { FORBIDDEN } from './stories';

export type Tier = 'rapida' | 'media' | 'lunga';
export const TIERS: ReadonlyArray<{ id: Tier; label: string; note: string; count: number }> = [
  { id: 'rapida', label: 'Rapida', note: 'fino a 20 minuti', count: 3 },
  { id: 'media', label: 'Media', note: 'da 30 a 50 minuti', count: 2 },
  { id: 'lunga', label: 'Lunga', note: "più di un'ora, anche con riposi", count: 2 },
];
export const tierLabel = (t: Tier) => TIERS.find((x) => x.id === t)!.label;

export type Recipe = {
  id: string;
  varietyId: string;
  /** the mushroom's name when the book was opened */
  mushroom: string;
  position: number;
  tier: Tier;
  title: string;
  intro: string;
  minutes: number;
  serves: number;
  ingredients: string[];
  steps: string[];
  tip: string;
};
/** what the database keeps in recipes.data */
export type RecipeData = Pick<Recipe, 'title' | 'intro' | 'minutes' | 'serves' | 'ingredients' | 'steps' | 'tip'>;

export const GENERAL = 'generale';
export type BookInfo = { id: string; mushroom: string | null; recipes: number; unlocked: boolean };
export type Customer = { id: string; fullName: string; email: string; createdAt: number; privacyAt: number | null; updatesAt: number | null; books: number };
export type Account = { email: string; fullName: string };

export const bookTitle = (b: Pick<BookInfo, 'id' | 'mushroom'>) => (b.id === GENERAL ? 'Un fungo, una ricetta' : `${b.mushroom}`);
export const bookSubtitle = (b: BookInfo) => (b.id === GENERAL
  ? `Il libro di benvenuto: ${b.recipes} ricette vegane, una per ogni fungo`
  : `${b.recipes} ricette vegane: ${TIERS.map((t) => `${t.count} ${t.label.toLowerCase().replace(/a$/, 'e')}`).join(', ')}`);
export const bookFileName = (b: Pick<BookInfo, 'id'>) => `ricette-${b.id}.pdf`;

/** Printed in every book: the law's sentence for fresh cultivated mushrooms, and how to treat them. */
export const COOK_NOTE = [
  'I funghi coltivati freschi vanno sempre mangiati ben cotti: nessuna ricetta di questo libro li usa crudi.',
  "Non lavarli sotto l'acqua: si puliscono con un panno umido o un pennello, e si taglia via solo la base del gambo.",
  'In frigorifero stanno in un sacchetto di carta, mai nella plastica chiusa, e danno il meglio nei primi giorni dalla raccolta.',
  'Le dosi sono per il numero di persone indicato in ogni ricetta; i tempi comprendono la preparazione.',
];

const minutesText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
export const recipeMeta = (r: Pick<Recipe, 'tier' | 'minutes' | 'serves'>) => `${tierLabel(r.tier)} · ${minutesText(r.minutes)} · per ${r.serves}`;

/** Problems with the book of one mushroom, in Italian; empty when it follows the rules. */
export function checkBook(recipes: Recipe[]): string[] {
  const p: string[] = [];
  for (const t of TIERS) {
    const n = recipes.filter((r) => r.tier === t.id).length;
    if (n < t.count) p.push(`Ricette ${t.label.toLowerCase().replace(/a$/, 'e')}: ${n}, ne servono almeno ${t.count}.`);
  }
  for (const r of recipes) {
    const text = [r.title, r.intro, ...r.ingredients, ...r.steps, r.tip].join(' ');
    if (!r.title.trim() || r.ingredients.length < 3 || r.steps.length < 2) p.push(`${r.id}: ricetta incompleta.`);
    if (FORBIDDEN.test(text)) p.push(`${r.id}: contiene una promessa sulla salute o un invito all'acquisto.`);
    if (NOT_VEGAN.test(text)) p.push(`${r.id}: contiene un ingrediente non vegano.`);
    if (/\bcrud[oaie]\b/i.test(r.ingredients.join(' ')) && /fungh|fungo/i.test(r.ingredients.join(' '))) p.push(`${r.id}: i funghi vanno cotti.`);
    if (r.tier === 'rapida' && r.minutes > 20) p.push(`${r.id}: una ricetta rapida sta in 20 minuti.`);
    if (r.tier === 'lunga' && r.minutes < 60) p.push(`${r.id}: una ricetta lunga dura almeno un'ora.`);
  }
  return p;
}

/** animal ingredients, as whole words (so "burro di arachidi" has to be written "crema di arachidi") */
export const NOT_VEGAN = /\b(burro|panna|latte(?! (?:di|d['’])\s*(?:cocco|soia|avena|mandorl\w*|riso))|formaggi\w*|parmigiano|pecorino|grana|ricotta|mozzarella|mascarpone|yogurt(?! (?:di|vegetale))|uov[oa]|tuorl\w*|album\w*|miele|carne|pollo|manzo|maiale|guanciale|pancetta|prosciutto|salsiccia|speck|lardo|strutto|pesce|acciug\w*|alici|tonno|gamber\w*|vongol\w*|cozze|gelatina|colla di pesce|brodo di (?:carne|pollo|pesce)|salsa di pesce|dashi di bonito|katsuobushi)\b/i;
