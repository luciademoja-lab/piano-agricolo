// La community dei clienti: la bacheca (discussioni con titolo e risposte) e le foto
// (acquisti, ricette, progressi dei substrati). Tutti vedono tutto: nessuna richiesta di amicizia.
// Le regole vere stanno nel database (migrazione 20261120090000_community.sql); qui forma dei dati e testi.

export type PostKind = 'bacheca' | 'foto';
export type Topic = 'ricette' | 'coltivazione' | 'domande' | 'chiacchiere';
export type PhotoTag = 'acquisto' | 'ricetta' | 'progressi';

export const TOPICS: ReadonlyArray<{ id: Topic; label: string }> = [
  { id: 'ricette', label: 'Ricette' },
  { id: 'coltivazione', label: 'Coltivare in casa' },
  { id: 'domande', label: 'Domande' },
  { id: 'chiacchiere', label: 'Chiacchiere' },
];
export const PHOTO_TAGS: ReadonlyArray<{ id: PhotoTag; label: string; hint: string }> = [
  { id: 'acquisto', label: 'Il mio acquisto', hint: 'I funghi appena arrivati' },
  { id: 'ricetta', label: 'La mia ricetta', hint: 'Il piatto che hai cucinato' },
  { id: 'progressi', label: 'I miei progressi', hint: 'Il tuo substrato, settimana dopo settimana' },
];
export const topicLabel = (t: Topic | null) => TOPICS.find((x) => x.id === t)?.label ?? '';
export const tagLabel = (t: PhotoTag | null) => PHOTO_TAGS.find((x) => x.id === t)?.label ?? '';

export type Post = {
  id: string;
  createdAt: number;
  /** first name and initial of the surname; the grower shows her first name */
  authorName: string;
  authorStaff: boolean;
  mine: boolean;
  kind: PostKind;
  topic: Topic | null;
  tag: PhotoTag | null;
  title: string | null;
  body: string;
  /** path in the private "community" storage: shown through a short-lived link */
  photo: string | null;
  varietyId: string | null;
  varietyName: string | null;
  likes: number;
  liked: boolean;
  comments: number;
  /** hidden by the admin: only she and the author still see it */
  hidden: boolean;
  lastActivity: number;
};
export type Comment = { id: string; createdAt: number; authorName: string; authorStaff: boolean; mine: boolean; body: string; hidden: boolean };
export type PostInput =
  | { kind: 'bacheca'; topic: Topic; title: string; body: string; variety: string | null }
  | { kind: 'foto'; tag: PhotoTag; body: string; variety: string | null };
export type Target = { post: string } | { comment: string };
export type Report = {
  id: string; createdAt: number; reason: string; reporterName: string;
  postId: string; commentId: string | null; kind: PostKind | 'commento'; excerpt: string; authorName: string; hidden: boolean;
};

export type OrderItem = { varietyId: string | null; label: string; kg: number };
export type Order = {
  id: string; createdAt: number; kind: 'ristorante' | 'privato';
  frequency: 'settimanale' | 'quindicinale' | 'mensile' | 'occasionale';
  status: 'nuova' | 'contattata' | 'cliente' | 'archiviata';
  note: string | null; items: OrderItem[];
};
/** what the customer reads for the admin's status of a preorder */
export const ORDER_STATUS: Record<Order['status'], string> = {
  nuova: 'Ricevuto',
  contattata: 'Ti ho scritto',
  cliente: 'Confermato',
  archiviata: 'Chiuso',
};

export const PAGE = 20;
export const MAX_TITLE = 120;
export const MAX_BODY = 4000;
export const MAX_COMMENT = 2000;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Like _community_name() in the database: "Anna Maria Bianchi" -> "Anna B."; the grower: her first name. */
export function displayName(fullName: string, staff: boolean): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  if (staff || words.length === 1) return words[0];
  return `${words[0]} ${words[words.length - 1].charAt(0).toUpperCase()}.`;
}

/** The problem with a post before sending it, or null. */
export function postProblem(i: PostInput, hasPhoto: boolean): string | null {
  if (i.body.length > MAX_BODY) return `Il testo è troppo lungo (al massimo ${MAX_BODY} caratteri).`;
  if (i.kind === 'bacheca') {
    if (!i.title.trim()) return 'Scrivi un titolo.';
    if (i.title.trim().length > MAX_TITLE) return `Il titolo è troppo lungo (al massimo ${MAX_TITLE} caratteri).`;
    if (!i.body.trim()) return 'Scrivi il messaggio.';
    return null;
  }
  return hasPhoto ? null : 'Scegli una foto.';
}

/** "adesso", "5 min fa", "3 ore fa", "ieri", or the date. */
export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'adesso';
  if (s < 3600) return `${Math.floor(s / 60)} min fa`;
  if (s < 86_400) { const h = Math.floor(s / 3600); return h === 1 ? "un'ora fa" : `${h} ore fa`; }
  if (s < 2 * 86_400) return 'ieri';
  return new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric', timeZone: 'Europe/Rome' });
}
