// The data layer the UI talks to. Two implementations:
//   supabaseRepo -> the real backend (Postgres functions + RLS, Auth, Realtime)
//   memoryRepo   -> same rules in memory, for demo mode and end-to-end tests
import type { DateStr } from '../lib/dates';
import type { ExpenseKind, Farm, PlantingInput, Settings } from '../lib/plan';
import type { ApplyResult, RuleChange, Rules } from '../lib/rules';
import type { Param, PublicVariety, Variety, VarietyRow } from '../lib/pricing';
import type { Interest, InterestInput, InterestOption, InterestStatus } from '../lib/interest';
import type { Todo, TodoInput, TodoStatus } from '../lib/todo';
import type { Account, BookInfo, Customer, Recipe } from '../lib/books';
import type { Comment, Order, Post, PostInput, PostKind, Report, Target } from '../lib/community';
import type { SignupInput } from '../../../backend/supabase/functions/_shared/signup.ts';

/** who works on the plan */
export type StaffRole = 'admin' | 'viewer';
/** cliente: someone who signed up on the site; sees only their own page */
export type Role = StaffRole | 'cliente';
export type Profile = { id: string; username: string; fullName: string; role: Role; active: boolean };
export type People = { me: Profile | null; profiles: Record<string, Profile> };
export type NewLogin = { username: string; fullName: string; password: string; role: StaffRole };
export type Mushrooms = { varieties: VarietyRow[]; params: Param[] };
export type NewManualExpense = { title: string; date: DateStr; amountMin: number; amountMax: number; kind: ExpenseKind; plantingId: string | null };

export interface Repo {
  readonly mode: 'live' | 'demo';
  /** Signed-in user id, or null. */
  session(): Promise<string | null>;
  /** staff sign in with their username, customers with their email */
  signIn(username: string, password: string): Promise<void>;
  /** Anyone: signs up as a customer and signs in. */
  signUp(i: SignupInput): Promise<void>;
  /** who is signed in: the email is what unlocks the books */
  loadAccount(): Promise<Account | null>;
  signOut(): Promise<void>;
  onAuthChange(cb: () => void): () => void;
  /** Calls back whenever someone changes the data. */
  subscribe(onChange: () => void): () => void;

  loadPeople(): Promise<People>;
  /** Catalogue, settings and the whole plan with its tasks and expenses. */
  loadFarm(): Promise<Farm>;

  /** admin: available space and grant deadline */
  setSettings(s: Settings): Promise<void>;
  /** admin: adds a crop to the plan with the tasks of its cycle and its initial investment; returns its id */
  addPlanting(p: PlantingInput): Promise<string>;
  deletePlanting(id: string): Promise<void>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  addTask(title: string, due: DateStr, plantingId: string | null): Promise<string>;
  deleteTask(id: string): Promise<void>;
  addExpense(e: NewManualExpense): Promise<string>;
  /** paid with the real amount, or back to planned (actual null) */
  setExpensePaid(id: string, paid: boolean, actual: number | null): Promise<void>;
  deleteExpense(id: string): Promise<void>;

  createLogin(l: NewLogin): Promise<{ id: string; username: string }>;
  resetPassword(userId: string, password: string): Promise<void>;
  updateProfile(id: string, fullName: string, role: StaffRole, active: boolean): Promise<void>;

  /** Catalogo funghi: anyone, without signing in. Only public varieties, only public fields, published list prices. */
  loadPublicCatalog(): Promise<PublicVariety[]>;
  /** staff (admin and read-only): every variety with costs, suppliers and sources, and the price parameters */
  loadMushrooms(): Promise<Mushrooms>;
  /** admin: creates or updates a variety (a species off the official list cannot be public) */
  saveVariety(v: Variety, position: number): Promise<void>;
  /** admin: the provisional list prices per kg the public sees; null = not decided yet */
  publishPrices(id: string, wholesale: number | null, retail: number | null): Promise<void>;
  /** admin: changes a price parameter; the source is required */
  setParam(key: string, value: number, source: string, url: string | null, date: DateStr | null): Promise<void>;

  /** Questionario: anyone, without signing in. The mushrooms to choose from, the sellable ones first. */
  loadInterestOptions(): Promise<InterestOption[]>;
  /** Questionario: anyone, without signing in, sends a request; returns its id. Nobody but the admin can read it back. */
  submitInterest(i: InterestInput): Promise<string>;
  /** admin: every request, newest first (they hold personal data: the read-only login gets none) */
  loadInterests(): Promise<Interest[]>;
  /** admin: where a request stands, and a note */
  updateInterest(id: string, status: InterestStatus, note: string): Promise<void>;
  /** admin: this person (their email) does not want updates any more */
  stopInterestUpdates(id: string): Promise<void>;
  /** admin: deletes every request with this person's email; returns how many */
  deleteInterest(id: string): Promise<number>;

  /** admin: the to-do list outside the crop cycles (the read-only login gets none) */
  loadTodos(): Promise<Todo[]>;
  /** admin: creates (id null) or changes a to-do; returns its id */
  saveTodo(id: string | null, input: TodoInput): Promise<string>;
  /** admin: to do -> waiting for an answer (from today) -> done, or back */
  setTodoStatus(id: string, status: TodoStatus): Promise<void>;
  deleteTodo(id: string): Promise<void>;

  /** Signed in: the recipe books; a customer gets the general one, and the one of each mushroom preordered with the same email */
  loadBooks(): Promise<BookInfo[]>;
  /** the recipes of a book, if it is unlocked for who asks */
  loadBook(id: string): Promise<Recipe[]>;
  /** admin: who signed up on the site */
  loadCustomers(): Promise<Customer[]>;
  /** admin: deletes a customer's account */
  deleteCustomer(id: string): Promise<void>;
  /** customer: deletes their own account, and signs out */
  deleteMyAccount(): Promise<void>;

  /** Signed in: the preorders sent from the questionnaire with the email of the sign-up, newest first */
  loadMyOrders(): Promise<Order[]>;

  /** Community (customers and the admin): the posts of the board or of the photos, newest first, 20 at a time */
  loadPosts(kind: PostKind, before?: number | null): Promise<Post[]>;
  /** one post, or null if it is gone (or hidden from who asks) */
  loadPost(id: string): Promise<Post | null>;
  loadComments(postId: string): Promise<Comment[]>;
  /** publishes a post; a photo post uploads its photo first (already resized); returns the id */
  publishPost(i: PostInput, photo: Blob | null): Promise<string>;
  addComment(postId: string, body: string): Promise<string>;
  setLike(postId: string, on: boolean): Promise<void>;
  /** the author or the admin; a post's photo goes too */
  removeContent(t: Target): Promise<void>;
  /** anyone in the community: tells the admin something is wrong */
  reportContent(t: Target, reason: string): Promise<void>;
  /** admin: hides or shows again; hiding closes its reports */
  hideContent(t: Target, hidden: boolean): Promise<void>;
  /** admin: the open reports, oldest first */
  loadReports(): Promise<Report[]>;
  /** admin: closes a report and leaves the post as it is */
  closeReport(id: string): Promise<void>;
  /** short-lived links to the community photos, by path */
  communityPhotoUrls(paths: string[]): Promise<Record<string, string>>;

  /** Regolamenti: the staff reads them, viewers included */
  loadRules(): Promise<Rules>;
  /** admin: applies the changes all or nothing (the editor and "Aggiorna con Claude" both use it) */
  applyRuleChanges(changes: RuleChange[], via: 'editor' | 'claude'): Promise<ApplyResult>;
  /** admin: stores a photo, video or PDF; returns its path, used in the text as rules-file:<path> */
  uploadRuleFile(file: Blob, name: string): Promise<string>;
  /** short-lived links to show stored files, by path */
  ruleFileUrls(paths: string[]): Promise<Record<string, string>>;
}

export type ErrorCode = 'forbidden' | 'invalid' | 'not_found' | 'not_signed_in' | 'bad_login' | 'conflict' | 'network';

export class RepoError extends Error {
  /** the raw database message, kept for diagnosing problems */
  detail?: string;
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

/** What to show when the data cannot be loaded: the database's own reason helps fix it. */
export function loadErrorText(e: unknown): string {
  const raw = e instanceof RepoError ? e.detail || e.message : e instanceof Error ? e.message : String(e);
  if (/column .* does not exist|relation .* does not exist|function .* does not exist|schema cache/i.test(raw)) {
    return `Al database manca l'ultimo aggiornamento (${raw}). Esegui "npx supabase --workdir backend db push --linked", poi ricarica la pagina.`;
  }
  return `Impossibile caricare i dati (${raw}). Controlla la connessione e ricarica la pagina.`;
}

const CODES: Record<string, ErrorCode> = {
  ERR_FORBIDDEN: 'forbidden', ERR_INVALID: 'invalid', ERR_NOT_FOUND: 'not_found', ERR_NOT_SIGNED_IN: 'not_signed_in',
};

/** Turns a Supabase Auth sign-in error into something the person can act on. */
export function signInError(message: string): RepoError {
  const m = (message || '').trim();
  if (/invalid login credentials/i.test(m)) return new RepoError('bad_login', 'Email (o nome utente) o password sbagliati.');
  if (/email not confirmed/i.test(m)) return new RepoError('bad_login', 'Questo login non è ancora confermato. In Supabase conferma l’utente (o ricrealo con "Auto Confirm User").');
  if (/api key/i.test(m)) return new RepoError('network', `Accesso non riuscito: ${m}. Controlla VITE_SUPABASE_ANON_KEY.`);
  if (/fetch|network/i.test(m)) return new RepoError('network', `Accesso non riuscito: ${m}. Controlla VITE_SUPABASE_URL e la connessione.`);
  return new RepoError('network', `Accesso non riuscito: ${m}`);
}

/** Turns a Postgres error message from our functions into a RepoError with a sentence ready to show. */
export function parseDbError(message: string): RepoError {
  const m = /(ERR_[A-Z_]+)(?::\s*(.*))?/.exec(message || '');
  if (!m) {
    const e = new RepoError('network', 'Impossibile salvare. Controlla la connessione e riprova.');
    e.detail = message;
    return e;
  }
  const code = CODES[m[1]] || 'invalid';
  const detail = (m[2] || '').trim();
  const text = detail ? detail.charAt(0).toUpperCase() + detail.slice(1) + (/[.!?]$/.test(detail) ? '' : '.') : code === 'not_signed_in' ? 'Entra di nuovo.' : 'Operazione non permessa.';
  const e = new RepoError(code, text);
  e.detail = message;
  return e;
}
