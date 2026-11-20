// In-memory repository with the same rules as the database functions.
// Used for demo mode (no Supabase configured) and for end-to-end tests.
import { CATALOG, cropById, type Catalog } from '../lib/catalog';
import { isDate, todayInRome, type DateStr } from '../lib/dates';
import {
  checkManualExpense, checkManualTask, checkPlanting, generateExpenses, generateTasks, usedSpace,
  type Expense, type FarmTask, type Planting, type Settings,
} from '../lib/plan';
import { filePath, type RuleChange } from '../lib/rules';
import { SEED_LIST, SEED_PARAMS, SEED_VARIETIES, toPublic, validateParam, validateVariety, type Param, type VarietyRow } from '../lib/pricing';
import { normalizeUsername, validatePassword, validateUsername } from '../../../backend/supabase/functions/_shared/username.ts';
import { STATUSES, validateInterest, type Interest, type InterestOption } from '../lib/interest';
import { TODO_STATUSES, checkTodo, type Todo } from '../lib/todo';
import { RepoError, type NewLogin, type Profile, type Repo, type StaffRole } from './repo';
import { GENERAL, type BookInfo, type Customer, type Recipe } from '../lib/books';
import { MAX_SIGNUPS_PER_HOUR, normalizeEmail, validateSignup } from '../../../backend/supabase/functions/_shared/signup.ts';
import { DEMO_RECIPES, type SeedRecipe } from './demoRecipes';
import { MAX_COMMENT, PAGE, displayName, postProblem, type Comment, type Order, type Post, type PostInput, type Report, type Target } from '../lib/community';
import { createMemoryRules } from './memoryRules';

export type SeedUser = { username: string; fullName: string; role: StaffRole; password: string };
export type Seed = {
  users: SeedUser[];
  now?: () => number;
  catalog?: Catalog;
  settings?: Partial<Settings>;
  /** demo Regolamenti, as the changes an admin would apply */
  rules?: RuleChange[];
  recipes?: SeedRecipe[];
};

let counter = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;
const fail = (code: ConstructorParameters<typeof RepoError>[0], msg: string): never => { throw new RepoError(code, msg); };
const fmt = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 2, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions);

export function createMemoryRepo(seed: Seed): Repo {
  const now = seed.now || Date.now;
  const today = (): DateStr => todayInRome(now());
  const catalog = structuredClone(seed.catalog || CATALOG);
  const profiles = new Map<string, Profile>();
  const passwords = new Map<string, string>();
  const settings: Settings = { outdoorM2: 1000, indoorM2: null, grantDeadline: null, ...seed.settings };
  let plantings: Planting[] = [];
  let tasks: FarmTask[] = [];
  let expenses: Expense[] = [];
  let me: string | null = null;
  const listeners = new Set<() => void>();
  const authListeners = new Set<() => void>();
  const rules = createMemoryRules(now, newId);
  const varieties: VarietyRow[] = SEED_VARIETIES.map((v, i) => ({
    variety: structuredClone(v), position: i + 1,
    list: SEED_LIST[v.id] ? { ...SEED_LIST[v.id], updatedAt: now() } : { wholesale: null, retail: null, updatedAt: null },
  }));
  const params: Param[] = structuredClone(SEED_PARAMS);
  let interests: Interest[] = [];
  // demo: a few generic examples, nothing personal
  let todos: Todo[] = [
    { id: 'todo-demo-1', title: 'Telefonare al CAA per un appuntamento', status: 'da_fare', who: 'CAA', due: todayInRome(now() + 6 * 86_400_000), waitingSince: null, note: null, link: null, doneAt: null, createdAt: now() },
    { id: 'todo-demo-2', title: 'Preventivo per le balle di substrato', status: 'in_attesa', who: 'Fornitore di substrato', due: null, waitingSince: todayInRome(now() - 8 * 86_400_000), note: 'Email inviata, nessuna risposta.', link: null, doneAt: null, createdAt: now() },
    { id: 'todo-demo-3', title: 'Questionario online sul sito', status: 'fatto', who: null, due: null, waitingSince: null, note: null, link: null, doneAt: now(), createdAt: now() },
  ];
  const DAY = 86_400_000;
  const recipes: SeedRecipe[] = structuredClone(seed.recipes || DEMO_RECIPES);
  // the community, like the community_* tables
  type MemPost = Omit<Post, 'authorName' | 'authorStaff' | 'mine' | 'likes' | 'liked' | 'comments' | 'varietyName' | 'lastActivity'> & { author: string };
  type MemComment = { id: string; createdAt: number; postId: string; author: string; body: string; hidden: boolean };
  let posts: MemPost[] = [];
  let comments: MemComment[] = [];
  let likes: Array<{ postId: string; userId: string }> = [];
  let reports: Array<{ id: string; createdAt: number; postId: string | null; commentId: string | null; reporter: string; reason: string; closed: boolean }> = [];
  const photos = new Map<string, string>();
  /** customers: their email (what they sign in with) and consents, by profile id */
  const customers = new Map<string, { email: string; createdAt: number; privacyAt: number | null; updatesAt: number | null }>();

  for (const u of seed.users) {
    const id = newId('u');
    profiles.set(id, { id, username: normalizeUsername(u.username), fullName: u.fullName, role: u.role, active: true });
    passwords.set(id, u.password);
  }
  if (seed.rules) rules.apply(seed.rules, null, 'editor');

  const byUsername = (u: string) => {
    const key = normalizeUsername(u);
    if (key.includes('@')) { const c = [...customers].find(([, v]) => v.email === key); return c ? profiles.get(c[0]) : undefined; }
    return [...profiles.values()].find((p) => p.username === key && p.role !== 'cliente');
  };
  const isStaff = (p: Profile) => p.role === 'admin' || p.role === 'viewer';
  /** like _my_varieties() in the database: the mushrooms preordered with the email of who is signed in */
  const myVarieties = (id: string) => { const email = customers.get(id)?.email; return new Set(interests.filter((r) => r.email === email).flatMap((r) => r.items.map((it) => it.varietyId)).filter((v): v is string => !!v)); };
  const nameOf = (varietyId: string) => varieties.find((r) => r.variety.id === varietyId)?.variety.commonName ?? varietyId;
  const posOf = (varietyId: string) => varieties.find((r) => r.variety.id === varietyId)?.position ?? 999;
  const toRecipe = (r: SeedRecipe): Recipe => ({ id: r.id, varietyId: r.varietyId, mushroom: nameOf(r.varietyId), position: r.position, tier: r.tier, title: r.title, intro: r.intro, minutes: r.minutes, serves: r.serves, ingredients: [...r.ingredients], steps: [...r.steps], tip: r.tip });
  const changed = () => listeners.forEach((f) => f());
  /** like _community_me(): customers and the admin */
  const member = (): Profile => { const p = current(); if (p.role !== 'cliente' && p.role !== 'admin') fail('forbidden', 'La community è per chi si è iscritto al sito.'); return p; };
  const nameFor = (id: string) => { const p = profiles.get(id); return p ? displayName(p.fullName, p.role === 'admin') : ''; };
  const seesPost = (p: Profile, x: MemPost) => !x.hidden || p.role === 'admin' || x.author === p.id;
  const toPost = (p: Profile, x: MemPost): Post => {
    const mine = comments.filter((k) => k.postId === x.id);
    return {
      ...x, authorName: nameFor(x.author), authorStaff: profiles.get(x.author)?.role === 'admin', mine: x.author === p.id,
      varietyName: x.varietyId ? nameOf(x.varietyId) : null,
      likes: likes.filter((l) => l.postId === x.id).length, liked: likes.some((l) => l.postId === x.id && l.userId === p.id),
      comments: mine.filter((k) => !k.hidden || p.role === 'admin' || k.author === p.id).length,
      lastActivity: Math.max(x.createdAt, ...mine.filter((k) => !k.hidden).map((k) => k.createdAt)),
    };
  };
  const forget = (id: string) => {
    const gone = new Set(posts.filter((x) => x.author === id).map((x) => x.id));
    posts = posts.filter((x) => x.author !== id);
    comments = comments.filter((k) => k.author !== id && !gone.has(k.postId));
    likes = likes.filter((l) => l.userId !== id && !gone.has(l.postId));
    reports = reports.filter((r) => r.reporter !== id && !(r.postId && gone.has(r.postId)) && !(r.commentId && !comments.some((k) => k.id === r.commentId)));
  };
  const targetOf = (t: Target) => ('post' in t ? { postId: t.post, commentId: null } : { postId: null, commentId: t.comment });
  const current = (): Profile => {
    if (!me) return fail('not_signed_in', 'Entra di nuovo.');
    const p = profiles.get(me);
    if (!p || !p.active) return fail('forbidden', 'Questo login non è attivo.');
    return p;
  };
  const admin = (msg = 'Hai accesso in sola lettura.') => { const p = current(); if (p.role !== 'admin') fail('forbidden', msg); return p; };
  const staff = () => { const p = current(); if (p.role !== 'admin' && p.role !== 'viewer') fail('forbidden', 'Non hai accesso a questa parte.'); return p; };
  const options = (): InterestOption[] => [...varieties]
    .filter((r) => r.variety.public)
    .map((r) => ({ r, sellable: r.variety.legal === 'ammesso' }))
    .sort((a, b) => Number(b.sellable) - Number(a.sellable) || a.r.position - b.r.position || (a.r.variety.id < b.r.variety.id ? -1 : 1))
    .map(({ r, sellable }) => ({ id: r.variety.id, commonName: r.variety.commonName, scientificName: r.variety.scientificName, sellable }));
  /** like the database policy: only an active admin sees the requests */
  const isAdminNow = () => { const p = me ? profiles.get(me) : undefined; return !!p && p.active && p.role === 'admin'; };
  const interestById = (id: string) => interests.find((r) => r.id === id) ?? fail('not_found', 'Questa richiesta non esiste più.');
  const plantingExists = (id: string | null) => { if (id !== null && !plantings.some((p) => p.id === id)) fail('not_found', 'Questa coltura non è più nel piano.'); };

  const repo: Repo = {
    mode: 'demo',
    async session() { return me; },
    async signIn(username, password) {
      const p = byUsername(username);
      if (!p || !p.active || passwords.get(p.id) !== password) fail('bad_login', 'Email (o nome utente) o password sbagliati.');
      me = p!.id;
      authListeners.forEach((f) => f());
    },
    async signOut() { me = null; authListeners.forEach((f) => f()); },
    async signUp(i) {
      const problem = validateSignup(i);
      if (problem) fail('invalid', problem);
      const email = normalizeEmail(i.email);
      if ([...customers.values()].some((c) => c.email === email)) fail('conflict', 'Con questa email sei già iscritta o iscritto: entra con la tua password.');
      if ([...customers.values()].filter((c) => c.createdAt > now() - 3_600_000).length >= MAX_SIGNUPS_PER_HOUR) fail('invalid', "In questo momento arrivano troppe iscrizioni: riprova tra un'ora.");
      const id = newId('c');
      profiles.set(id, { id, username: `c-${id}`, fullName: i.name.trim(), role: 'cliente', active: true });
      passwords.set(id, i.password);
      customers.set(id, { email, createdAt: now(), privacyAt: now(), updatesAt: i.updates ? now() : null });
      me = id;
      authListeners.forEach((f) => f());
    },
    async loadAccount() {
      if (!me) return null;
      const p = profiles.get(me)!;
      return { email: customers.get(me)?.email ?? `${p.username}@login.piano-agricolo.app`, fullName: p.fullName };
    },
    async loadBooks() {
      const p = current();
      const mine = myVarieties(p.id);
      const general = recipes.filter((r) => r.inGeneral).length;
      const ids = [...new Set(recipes.map((r) => r.varietyId))].sort((a, b) => posOf(a) - posOf(b));
      return [
        ...(general ? [{ id: GENERAL, mushroom: null, recipes: general, unlocked: true }] : []),
        ...ids.map((id): BookInfo => ({ id, mushroom: nameOf(id), recipes: recipes.filter((r) => r.varietyId === id).length, unlocked: isStaff(p) || mine.has(id) })),
      ];
    },
    async loadBook(id) {
      const p = current();
      if (id === GENERAL) return recipes.filter((r) => r.inGeneral).sort((a, b) => posOf(a.varietyId) - posOf(b.varietyId) || a.position - b.position).map(toRecipe);
      if (!recipes.some((r) => r.varietyId === id)) fail('not_found', 'Questo libro non esiste.');
      if (!isStaff(p) && !myVarieties(p.id).has(id)) fail('forbidden', 'Questo libro si sblocca preordinando il fungo, con la stessa email con cui ti sei iscritta o iscritto.');
      return recipes.filter((r) => r.varietyId === id).sort((a, b) => a.position - b.position).map(toRecipe);
    },
    async loadCustomers() {
      admin();
      return [...customers].map(([id, c]): Customer => ({
        id, fullName: profiles.get(id)!.fullName, email: c.email, createdAt: c.createdAt, privacyAt: c.privacyAt, updatesAt: c.updatesAt,
        books: [...myVarieties(id)].filter((v) => recipes.some((r) => r.varietyId === v)).length,
      })).sort((a, b) => b.createdAt - a.createdAt);
    },
    async deleteCustomer(id) {
      admin();
      if (!customers.has(id)) fail('not_found', 'Questo iscritto non esiste più.');
      customers.delete(id); profiles.delete(id); passwords.delete(id); forget(id);
      changed();
    },
    async deleteMyAccount() {
      const p = current();
      if (p.role !== 'cliente') fail('forbidden', "I login dello staff li gestisce l'admin.");
      customers.delete(p.id); profiles.delete(p.id); passwords.delete(p.id); forget(p.id);
      me = null;
      authListeners.forEach((f) => f());
    },
    async loadMyOrders() {
      const p = current();
      const email = customers.get(p.id)?.email;
      return interests.filter((r) => email && r.email.toLowerCase() === email).sort((a, b) => b.createdAt - a.createdAt)
        .map((r): Order => ({ id: r.id, createdAt: r.createdAt, kind: r.kind, frequency: r.frequency, status: r.status, note: r.note, items: r.items.map((it) => ({ varietyId: it.varietyId, label: it.label, kg: it.kg })) }));
    },
    async loadPosts(kind, before) {
      const p = member();
      return posts.filter((x) => x.kind === kind && seesPost(p, x) && (before == null || x.createdAt < before))
        .sort((a, b) => b.createdAt - a.createdAt).slice(0, PAGE).map((x) => toPost(p, x));
    },
    async loadPost(id) {
      const p = member();
      const x = posts.find((y) => y.id === id);
      return x && seesPost(p, x) ? toPost(p, x) : null;
    },
    async loadComments(postId) {
      const p = member();
      const x = posts.find((y) => y.id === postId);
      if (!x || !seesPost(p, x)) fail('not_found', "Questo post non c'è più.");
      return comments.filter((k) => k.postId === postId && (!k.hidden || p.role === 'admin' || k.author === p.id))
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((k): Comment => ({ id: k.id, createdAt: k.createdAt, authorName: nameFor(k.author), authorStaff: profiles.get(k.author)?.role === 'admin', mine: k.author === p.id, body: k.body, hidden: k.hidden }));
    },
    async publishPost(i: PostInput, photo) {
      const p = member();
      const problem = postProblem(i, !!photo);
      if (problem) fail('invalid', problem);
      if (posts.filter((x) => x.author === p.id && x.createdAt > now() - DAY).length >= 20) fail('invalid', 'Hai già pubblicato 20 post oggi, riprova domani.');
      let path: string | null = null;
      if (i.kind === 'foto' && photo) {
        path = `${p.id}/${crypto.randomUUID()}.jpg`;
        photos.set(path, typeof URL.createObjectURL === 'function' ? URL.createObjectURL(photo) : `https://demo.invalid/${path}`);
      }
      const variety = i.variety && varieties.some((r) => r.variety.id === i.variety && r.variety.public) ? i.variety : null;
      const id = newId('p');
      posts.push({
        id, createdAt: now(), author: p.id, kind: i.kind, topic: i.kind === 'bacheca' ? i.topic : null, tag: i.kind === 'foto' ? i.tag : null,
        title: i.kind === 'bacheca' ? i.title.trim() : null, body: i.body.trim(), photo: path, varietyId: variety, hidden: false,
      });
      changed();
      return id;
    },
    async addComment(postId, body) {
      const p = member();
      const x = posts.find((y) => y.id === postId);
      if (!x || !seesPost(p, x)) fail('not_found', "Questo post non c'è più.");
      if (body.trim().length < 1 || body.trim().length > MAX_COMMENT) fail('invalid', `Il commento va da 1 a ${MAX_COMMENT} caratteri.`);
      const id = newId('k');
      comments.push({ id, createdAt: now(), postId, author: p.id, body: body.trim(), hidden: false });
      changed();
      return id;
    },
    async setLike(postId, on) {
      const p = member();
      if (!posts.some((x) => x.id === postId && !x.hidden)) fail('not_found', "Questo post non c'è più.");
      likes = likes.filter((l) => !(l.postId === postId && l.userId === p.id));
      if (on) likes.push({ postId, userId: p.id });
      changed();
    },
    async removeContent(t) {
      const p = member();
      if ('post' in t) {
        const x = posts.find((y) => y.id === t.post);
        if (!x || (x.author !== p.id && p.role !== 'admin')) fail('forbidden', 'Puoi cancellare solo quello che hai scritto tu.');
        posts = posts.filter((y) => y.id !== t.post);
        comments = comments.filter((k) => k.postId !== t.post);
        likes = likes.filter((l) => l.postId !== t.post);
        reports = reports.filter((r) => r.postId !== t.post);
        if (x!.photo) photos.delete(x!.photo);
      } else {
        const k = comments.find((y) => y.id === t.comment);
        if (!k || (k.author !== p.id && p.role !== 'admin')) fail('forbidden', 'Puoi cancellare solo quello che hai scritto tu.');
        comments = comments.filter((y) => y.id !== t.comment);
        reports = reports.filter((r) => r.commentId !== t.comment);
      }
      changed();
    },
    async reportContent(t, reason) {
      const p = member();
      if (reason.trim().length < 1 || reason.trim().length > 500) fail('invalid', 'Scrivi in poche parole cosa non va (fino a 500 caratteri).');
      const { postId, commentId } = targetOf(t);
      if ((postId && !posts.some((x) => x.id === postId)) || (commentId && !comments.some((k) => k.id === commentId))) fail('not_found', "Non c'è più.");
      if (!reports.some((r) => !r.closed && r.reporter === p.id && r.postId === postId && r.commentId === commentId)) {
        reports.push({ id: newId('r'), createdAt: now(), postId, commentId, reporter: p.id, reason: reason.trim(), closed: false });
      }
      changed();
    },
    async hideContent(t, hidden) {
      admin();
      const { postId, commentId } = targetOf(t);
      const item = postId ? posts.find((x) => x.id === postId) : comments.find((k) => k.id === commentId);
      if (!item) fail('not_found', "Non c'è più.");
      item!.hidden = hidden;
      if (hidden) reports.forEach((r) => { if (!r.closed && r.postId === postId && r.commentId === commentId) r.closed = true; });
      changed();
    },
    async loadReports() {
      admin();
      return reports.filter((r) => !r.closed).sort((a, b) => a.createdAt - b.createdAt).map((r): Report => {
        const k = r.commentId ? comments.find((y) => y.id === r.commentId) : undefined;
        const x = posts.find((y) => y.id === (r.postId ?? k?.postId))!;
        return {
          id: r.id, createdAt: r.createdAt, reason: r.reason, reporterName: nameFor(r.reporter), postId: x.id, commentId: r.commentId,
          kind: k ? 'commento' : x.kind, excerpt: (k ? k.body : `${x.title ? `${x.title} — ` : ''}${x.body}`).slice(0, 280),
          authorName: nameFor(k ? k.author : x.author), hidden: k ? k.hidden : x.hidden,
        };
      });
    },
    async closeReport(id) {
      admin();
      const r = reports.find((y) => y.id === id && !y.closed);
      if (!r) fail('not_found', 'Segnalazione già chiusa.');
      r!.closed = true;
      changed();
    },
    async communityPhotoUrls(paths) {
      member();
      return Object.fromEntries(paths.filter((x) => photos.has(x)).map((x) => [x, photos.get(x)!]));
    },
    onAuthChange(cb) { authListeners.add(cb); return () => authListeners.delete(cb); },
    subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },

    async loadPeople() {
      current();
      return { me: { ...profiles.get(me!)! }, profiles: Object.fromEntries([...profiles.values()].map((p) => [p.id, { ...p }])) };
    },
    async loadFarm() {
      current();
      return structuredClone({ catalog, settings, plantings, tasks: [...tasks].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), expenses });
    },

    async setSettings(s) {
      admin();
      if (!(s.outdoorM2 > 0)) fail('invalid', 'Indica i m² esterni disponibili (più di 0).');
      if (s.indoorM2 !== null && !(s.indoorM2 >= 0)) fail('invalid', 'I m² interni non possono essere negativi.');
      if (s.grantDeadline !== null && !isDate(s.grantDeadline)) fail('invalid', 'Data non valida.');
      const out = usedSpace(plantings, catalog, 'outdoor'), inn = usedSpace(plantings, catalog, 'indoor');
      if (s.outdoorM2 < out) fail('invalid', `Le colture nel piano usano già ${fmt(out)} m² esterni.`);
      if (inn > 0 && (s.indoorM2 === null || s.indoorM2 < inn)) fail('invalid', `Le colture nel piano usano già ${fmt(inn)} m² interni.`);
      Object.assign(settings, s); changed();
    },
    async addPlanting(input) {
      admin();
      const check = checkPlanting(input, { catalog, settings, plantings }, today());
      if (check.errors.length) fail('invalid', check.errors[0]);
      const crop = cropById(catalog, input.cropId)!;
      const id = newId('p');
      plantings.push({ ...input, id, heads: crop.scale === 'capi' ? input.heads : null, note: input.note.trim(), createdAt: now() });
      for (const t of generateTasks(crop, input.start, today())) tasks.push({ ...t, id: newId('t'), plantingId: id, done: false, doneAt: null });
      for (const e of generateExpenses(crop, input)) expenses.push({ ...e, id: newId('e'), plantingId: id, paid: false, actualAmount: null });
      changed();
      return id;
    },
    async deletePlanting(id) {
      admin();
      plantingExists(id);
      plantings = plantings.filter((p) => p.id !== id);
      tasks = tasks.filter((t) => t.plantingId !== id);
      expenses = expenses.filter((e) => e.plantingId !== id);
      changed();
    },
    async setTaskDone(id, done) {
      admin();
      const t = tasks.find((x) => x.id === id) ?? fail('not_found', 'Questo task non esiste più.');
      t.done = done; t.doneAt = done ? now() : null; changed();
    },
    async addTask(title, due, plantingId) {
      admin();
      const e = checkManualTask(title, due); if (e) fail('invalid', e);
      plantingExists(plantingId);
      const id = newId('t');
      tasks.push({ id, plantingId, title: title.trim(), due, done: false, doneAt: null, source: 'manual' }); changed();
      return id;
    },
    async deleteTask(id) {
      admin();
      if (!tasks.some((t) => t.id === id)) fail('not_found', 'Questo task non esiste più.');
      tasks = tasks.filter((t) => t.id !== id); changed();
    },
    async addExpense(x) {
      admin();
      const e = checkManualExpense(x.title, x.date, x.amountMin, x.amountMax); if (e) fail('invalid', e);
      plantingExists(x.plantingId);
      const id = newId('e');
      expenses.push({ ...x, id, title: x.title.trim(), paid: false, actualAmount: null, source: 'manual' }); changed();
      return id;
    },
    async setExpensePaid(id, paid, actual) {
      admin();
      if (paid && !(actual !== null && actual >= 0)) fail('invalid', 'Indica quanto hai pagato.');
      const e = expenses.find((x) => x.id === id) ?? fail('not_found', 'Questa spesa non esiste più.');
      e.paid = paid; e.actualAmount = paid ? actual : null; changed();
    },
    async deleteExpense(id) {
      admin();
      if (!expenses.some((e) => e.id === id)) fail('not_found', 'Questa spesa non esiste più.');
      expenses = expenses.filter((e) => e.id !== id); changed();
    },

    async createLogin(l: NewLogin) {
      admin('Solo l’admin può gestire i login.');
      const username = normalizeUsername(l.username);
      const e = validateUsername(username) || (!l.fullName.trim() ? 'Il nome completo è obbligatorio.' : null) || validatePassword(l.password);
      if (e) fail('invalid', e);
      if (byUsername(username)) fail('conflict', 'Questo nome utente è già in uso.');
      const id = newId('u');
      profiles.set(id, { id, username, fullName: l.fullName.trim(), role: l.role, active: true });
      passwords.set(id, l.password); changed();
      return { id, username };
    },
    async resetPassword(userId, password) {
      admin('Solo l’admin può gestire i login.');
      const e = validatePassword(password); if (e) fail('invalid', e);
      if (!profiles.has(userId)) fail('not_found', 'Questa persona non esiste.');
      passwords.set(userId, password);
    },
    async updateProfile(id, fullName, role, active) {
      const p = admin('Solo l’admin può cambiare le persone.');
      if (id === p.id && (role !== 'admin' || !active)) fail('invalid', 'Non puoi togliere a te stessa l’accesso da admin.');
      const t = profiles.get(id) ?? fail('not_found', 'Questa persona non esiste.');
      Object.assign(t, { fullName: fullName.trim(), role, active }); changed();
    },

    async loadPublicCatalog() {
      return varieties.filter((r) => r.variety.public)
        .sort((a, b) => Number(b.variety.legal === 'ammesso') - Number(a.variety.legal === 'ammesso') || a.position - b.position || (a.variety.id < b.variety.id ? -1 : 1))
        .map((r) => structuredClone(toPublic(r)));
    },
    async loadMushrooms() {
      staff();
      return structuredClone({ varieties: [...varieties].sort((a, b) => a.position - b.position), params: [...params].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) });
    },
    async saveVariety(v, position) {
      admin();
      const e = validateVariety(v); if (e.length) fail('invalid', e[0]);
      const row = varieties.find((r) => r.variety.id === v.id);
      if (row) { row.variety = structuredClone(v); row.position = position; }
      else varieties.push({ variety: structuredClone(v), position, list: { wholesale: null, retail: null, updatedAt: null } });
      changed();
    },
    async publishPrices(id, wholesale, retail) {
      admin();
      if ((wholesale !== null && !(wholesale > 0)) || (retail !== null && !(retail > 0))) fail('invalid', 'I prezzi del listino devono essere più di 0.');
      const row = varieties.find((r) => r.variety.id === id) ?? fail('not_found', 'Questa varietà non esiste più.');
      row.list = { wholesale, retail, updatedAt: wholesale === null && retail === null ? null : now() };
      changed();
    },
    async setParam(key, value, source, url, date) {
      admin();
      const e = validateParam(key, value, source); if (e.length) fail('invalid', e[0]);
      if (url && !/^https?:\/\//.test(url.trim())) fail('invalid', 'Il link della fonte deve iniziare con http:// o https://.');
      if (date !== null && !isDate(date)) fail('invalid', 'Data non valida.');
      const p = params.find((x) => x.key === key)!;
      Object.assign(p, { value, source: source.trim(), url: url?.trim() || null, date });
      changed();
    },

    async loadTodos() {
      current();
      return isAdminNow() ? structuredClone(todos) : [];
    },
    async saveTodo(id, input) {
      admin();
      const bad = checkTodo(input);
      if (bad) fail('invalid', bad);
      const since = input.status === 'in_attesa' ? input.waitingSince || today() : input.waitingSince || null;
      const fields = {
        title: input.title.trim(), status: input.status, who: input.who.trim() || null, due: input.due || null, waitingSince: since,
        note: input.note.trim() || null, link: input.link.trim() || null,
      };
      if (id === null) {
        const nid = newId('todo');
        todos.push({ ...fields, id: nid, doneAt: input.status === 'fatto' ? now() : null, createdAt: now() });
        changed();
        return nid;
      }
      const t = todos.find((x) => x.id === id) ?? fail('not_found', 'Questa cosa da fare non esiste più.');
      Object.assign(t, fields, { doneAt: input.status === 'fatto' ? t.doneAt ?? now() : null });
      changed();
      return id;
    },
    async setTodoStatus(id, status) {
      admin();
      if (!TODO_STATUSES.some((s) => s.id === status)) fail('invalid', 'Stato non valido.');
      const t = todos.find((x) => x.id === id) ?? fail('not_found', 'Questa cosa da fare non esiste più.');
      t.status = status;
      if (status === 'in_attesa') t.waitingSince = t.waitingSince ?? today();
      t.doneAt = status === 'fatto' ? t.doneAt ?? now() : null;
      changed();
    },
    async deleteTodo(id) {
      admin();
      if (!todos.some((x) => x.id === id)) fail('not_found', 'Questa cosa da fare non esiste più.');
      todos = todos.filter((x) => x.id !== id);
      changed();
    },
    async loadInterestOptions() { return options(); },
    async submitInterest(i) {
      const opts = options();
      const problems = validateInterest(i, opts);
      if (problems.length) fail('invalid', problems[0].message);
      const email = i.email.trim().toLowerCase();
      if (interests.filter((r) => r.email === email && r.createdAt > now() - DAY).length >= 3) {
        fail('invalid', 'Oggi hai già inviato tre richieste con questa email: se devi cambiare qualcosa, scrivimi.');
      }
      const id = newId('i');
      const t = now();
      interests.push({
        id, createdAt: t, kind: i.kind, name: i.name.trim(), business: i.kind === 'ristorante' ? i.business.trim() || null : null,
        town: i.town.trim(), email, phone: i.phone.trim() || null, frequency: i.frequency, note: i.note.trim() || null,
        updatesAt: i.updates ? t : null, updatesStoppedAt: null, status: 'nuova', adminNote: null,
        items: i.items.map((it) => ({
          varietyId: it.variety, label: it.variety ? opts.find((o) => o.id === it.variety)!.commonName : (it.other || '').trim(), kg: Math.round(it.kg * 100) / 100,
        })),
      });
      changed();
      return id;
    },
    async loadInterests() {
      current();
      if (!isAdminNow()) return [];
      return structuredClone([...interests].sort((a, b) => b.createdAt - a.createdAt));
    },
    async updateInterest(id, status, note) {
      admin();
      if (!STATUSES.some((s) => s.id === status)) fail('invalid', 'Stato non valido.');
      if (note.length > 2000) fail('invalid', 'La nota è troppo lunga (al massimo 2000 caratteri).');
      const r = interestById(id);
      r.status = status; r.adminNote = note.trim() || null; changed();
    },
    async stopInterestUpdates(id) {
      admin();
      const email = interestById(id).email;
      for (const r of interests) if (r.email === email && r.updatesStoppedAt === null) r.updatesStoppedAt = now();
      changed();
    },
    async deleteInterest(id) {
      admin();
      const email = interestById(id).email;
      const before = interests.length;
      interests = interests.filter((r) => r.email !== email);
      changed();
      return before - interests.length;
    },

    async loadRules() { current(); return rules.load(); },
    async applyRuleChanges(changes, via) {
      const p = admin('Solo l’admin può cambiare i regolamenti.');
      const res = rules.apply(changes, p.id, via);
      changed();
      return res;
    },
    async uploadRuleFile(file, name) {
      admin('Solo l’admin può aggiungere file ai regolamenti.');
      const path = filePath(name, now(), Math.random().toString(36).slice(2, 10));
      rules.files.set(path, typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : `https://demo.invalid/${path}`);
      return path;
    },
    async ruleFileUrls(paths) {
      current();
      return Object.fromEntries(paths.filter((p) => rules.files.has(p)).map((p) => [p, rules.files.get(p)!]));
    },
  };
  return repo;
}
