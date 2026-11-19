// Customers who sign up on the site: they see their recipe books and nothing of the plan.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TestDb, createCustomer, failure } from './db';

let db: TestDb;
let admin: string, viewer: string, anna: string, bruno: string;
const as = (id: string) => ({ id });
const lit = (o: unknown) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const recipe = (id: string, variety: string, position: number, general = false) =>
  `('${id}', '${variety}', ${position}, 'rapida', ${general}, ${lit({ title: `Ricetta ${id}`, intro: '', minutes: 15, serves: 2, ingredients: ['a'], steps: ['b'], tip: '' })})`;

beforeAll(() => {
  db = TestDb.create();
  admin = db.createUser('lucia', 'Lucia De Mojà', 'admin');
  viewer = db.createUser('socio', 'Un socio', 'viewer');
  anna = createCustomer(db, 'anna@example.it', 'Anna Bianchi', true);
  bruno = createCustomer(db, 'Bruno@Example.it', 'Bruno Verdi');
  db.exec('super', `insert into recipes (id, variety_id, position, tier, in_general, data) values
    ${recipe('pioppino-1', 'pioppino', 1, true)}, ${recipe('pioppino-2', 'pioppino', 2)},
    ${recipe('hericium-1', 'hericium', 1, true)}, ${recipe('hericium-2', 'hericium', 2)}`);
});
afterAll(() => db?.drop());

describe('a new customer', () => {
  it('gets the cliente role, an internal username and the consents with their date', () => {
    expect(db.rows('super', `select role, username ~ '^c-[0-9a-f]{24}$' as internal, full_name from profiles where id = '${anna}'`)).toEqual([{ role: 'cliente', internal: true, full_name: 'Anna Bianchi' }]);
    expect(db.rows('super', `select privacy_at is not null as privacy, updates_at is not null as updates from customers where id = '${anna}'`)).toEqual([{ privacy: true, updates: true }]);
    expect(db.value('super', `select updates_at is null from customers where id = '${bruno}'`)).toBe(true);
  });
  it('is a customer whatever the sign-up sends, even with a staff address or a role in its own metadata', () => {
    db.exec('super', `insert into auth.users (email, raw_user_meta_data) values ('furbo@login.piano-agricolo.app', '{"username":"furbo","role":"admin"}')`);
    expect(db.value('super', "select role from profiles where username = 'furbo'")).toBe('cliente');
  });
  it('keeps the staff logins as they were', () => {
    expect(db.rows('super', "select username, role from profiles where username in ('lucia', 'socio') order by 1")).toEqual([{ username: 'lucia', role: 'admin' }, { username: 'socio', role: 'viewer' }]);
    expect(db.value('super', `select count(*)::int from customers where id in ('${admin}', '${viewer}')`)).toBe(0);
  });
});

describe('what a customer sees of the plan', () => {
  it('nothing: no crops, expenses, tasks, rules, varieties, requests or to-dos', () => {
    for (const t of ['crop_catalog', 'plantings', 'farm_tasks', 'expenses', 'farm_settings', 'rules_sections', 'rules_entries', 'rules_log', 'varieties', 'price_params', 'interests', 'interest_items', 'todos', 'recipes']) {
      expect(db.value(as(anna), `select count(*)::int from ${t}`), t).toBe(0);
    }
    expect(db.value(as(viewer), 'select count(*)::int from crop_catalog')).toBeGreaterThan(0);
    expect(db.value(as(viewer), 'select count(*)::int from farm_settings')).toBe(1);
  });
  it('only their own profile and consents', () => {
    expect(db.rows(as(anna), 'select full_name from profiles')).toEqual([{ full_name: 'Anna Bianchi' }]);
    expect(db.value(as(anna), 'select count(*)::int from customers')).toBe(1);
    expect(db.value(as(viewer), 'select count(*)::int from profiles')).toBeGreaterThanOrEqual(4);
  });
  it('cannot change anything', () => {
    expect(failure(() => db.exec(as(anna), "select task_add('x', current_date, null)"))).toMatch(/ERR_FORBIDDEN/);
    expect(failure(() => db.exec(as(anna), 'select * from customers_list()'))).toMatch(/ERR_FORBIDDEN/);
    expect(failure(() => db.exec(as(anna), `select customer_delete('${bruno}')`))).toMatch(/ERR_FORBIDDEN/);
  });
});

describe('the recipe books', () => {
  it('give every customer the general book, and the others locked', () => {
    expect(db.rows(as(anna), 'select id, recipes, unlocked from books()')).toEqual([
      { id: 'generale', recipes: 2, unlocked: true }, { id: 'pioppino', recipes: 2, unlocked: false }, { id: 'hericium', recipes: 2, unlocked: false },
    ]);
    expect(db.rows<{ id: string }>(as(anna), "select id from book('generale')").map((r) => r.id)).toEqual(['pioppino-1', 'hericium-1']);
    expect(failure(() => db.rows(as(anna), "select id from book('pioppino')"))).toMatch(/si sblocca preordinando/);
    expect(failure(() => db.rows(as(anna), "select id from book('nope')"))).toMatch(/ERR_NOT_FOUND/);
  });
  it('unlock the book of each mushroom preordered with the same email, whatever its capitals', () => {
    db.exec('anon', `select interest_submit(${lit({ kind: 'privato', name: 'Bruno', town: 'Polistena', email: 'bruno@example.it', frequency: 'mensile', privacy: true, items: [{ variety: 'pioppino', kg: 1 }, { other: 'Porcini', kg: 1 }] })})`);
    expect(db.rows(as(bruno), 'select id, unlocked from books()')).toEqual([{ id: 'generale', unlocked: true }, { id: 'pioppino', unlocked: true }, { id: 'hericium', unlocked: false }]);
    expect(db.rows<{ id: string }>(as(bruno), "select id from book('pioppino')").map((r) => r.id)).toEqual(['pioppino-1', 'pioppino-2']);
    expect(db.rows(as(anna), "select unlocked from books() where id = 'pioppino'")).toEqual([{ unlocked: false }]);
  });
  it('are all open to the staff, and closed to who is not signed in', () => {
    expect(db.value(as(admin), 'select bool_and(unlocked) from books()')).toBe(true);
    expect(db.value(as(viewer), "select count(*)::int from book('hericium')")).toBe(2);
    expect(failure(() => db.rows('anon', 'select * from books()'))).toMatch(/permission denied/);
    expect(failure(() => db.rows('anon', "select * from book('generale')"))).toMatch(/permission denied/);
  });
});

describe('the admin', () => {
  it('sees who signed up, with the consents and the books unlocked', () => {
    const rows = db.rows<{ full_name: string; email: string; updates: boolean; books: number }>(as(admin), "select full_name, email, updates_at is not null as updates, books from customers_list() where email ilike '%example.it' order by full_name");
    expect(rows).toEqual([
      { full_name: 'Anna Bianchi', email: 'anna@example.it', updates: true, books: 0 },
      { full_name: 'Bruno Verdi', email: 'Bruno@Example.it', updates: false, books: 1 },
    ]);
    expect(failure(() => db.rows(as(viewer), 'select * from customers_list()'))).toMatch(/ERR_FORBIDDEN/);
  });
  it('can delete a customer, and a customer can delete their own account, but not a staff login', () => {
    expect(failure(() => db.exec(as(admin), 'select account_delete()'))).toMatch(/li gestisce l'admin/);
    expect(failure(() => db.exec(as(admin), `select customer_delete('${viewer}')`))).toMatch(/ERR_NOT_FOUND/);
    db.exec(as(admin), `select customer_delete('${anna}')`);
    db.exec(as(bruno), 'select account_delete()');
    expect(db.value('super', `select count(*)::int from auth.users where id in ('${anna}', '${bruno}')`)).toBe(0);
    expect(db.value('super', "select count(*)::int from profiles where role = 'cliente' and username like 'c-%'")).toBe(0);
    expect(db.value('super', 'select count(*)::int from customers')).toBe(0);
  });
});
