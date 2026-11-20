// The customers' own orders, and the community: a board and a photo feed where everyone sees everyone.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TestDb, createCustomer, failure } from './db';

let db: TestDb;
let admin: string, viewer: string, anna: string, bruno: string;
const as = (id: string) => ({ id });
const lit = (o: unknown) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const publish = (who: string, p: unknown) => db.value<string>(as(who), `select community_publish(${lit(p)})`);
const photo = (who: string, n: string) => `${who}/${n.repeat(8)}-0000-4000-8000-000000000000.jpg`;

beforeAll(() => {
  db = TestDb.create();
  admin = db.createUser('lucia', 'Lucia De Mojà', 'admin');
  viewer = db.createUser('socio', 'Un socio', 'viewer');
  anna = createCustomer(db, 'anna@example.it', 'Anna Maria Bianchi');
  bruno = createCustomer(db, 'bruno@example.it', 'Bruno');
});
afterAll(() => db?.drop());

describe('the orders of a customer', () => {
  it('are the preorders sent with the email of the sign-up, newest first, and nobody else\'s', () => {
    db.exec('super', `
      insert into interests (id, kind, name, town, email, frequency, privacy_at, created_at) values
        ('11111111-1111-4111-8111-111111111111', 'privato', 'Anna', 'Cinquefrondi', 'ANNA@example.it', 'mensile', now(), now() - interval '2 days'),
        ('22222222-2222-4222-8222-222222222222', 'privato', 'Anna', 'Cinquefrondi', 'anna@example.it', 'settimanale', now(), now()),
        ('33333333-3333-4333-8333-333333333333', 'privato', 'Altro', 'Polistena', 'altro@example.it', 'mensile', now(), now());
      insert into interest_items (interest_id, position, variety_id, label, kg) values
        ('22222222-2222-4222-8222-222222222222', 1, 'pioppino', 'Pioppino', 1.5),
        ('22222222-2222-4222-8222-222222222222', 2, null, 'Spugnole', 0.5)`);
    const rows = db.rows<{ id: string; frequency: string; status: string; items: unknown }>(as(anna), 'select id, frequency, status, items from my_orders()');
    expect(rows.map((r) => r.frequency)).toEqual(['settimanale', 'mensile']);
    expect(rows[0].status).toBe('nuova');
    expect(rows[0].items).toEqual([{ variety: 'pioppino', label: 'Pioppino', kg: 1.5 }, { variety: null, label: 'Spugnole', kg: 0.5 }]);
    expect(db.value(as(bruno), 'select count(*)::int from my_orders()')).toBe(0);
    expect(failure(() => db.exec('anon', 'select * from my_orders()'))).toMatch(/permission denied|ERR_NOT_SIGNED_IN/);
  });
});

describe('who is in the community', () => {
  it('the customers and the admin; not the read-only staff login, not anonymous visitors', () => {
    expect(db.value(as(anna), "select count(*)::int from community_posts('bacheca')")).toBe(0);
    expect(db.value(as(admin), "select count(*)::int from community_posts('bacheca')")).toBe(0);
    expect(failure(() => db.exec(as(viewer), "select * from community_posts('bacheca')"))).toMatch(/ERR_FORBIDDEN/);
    expect(failure(() => db.exec('anon', "select * from community_posts('bacheca')"))).toMatch(/permission denied/);
  });
  it('nobody reads or writes the tables directly', () => {
    for (const t of ['community_posts', 'community_comments', 'community_likes', 'community_reports']) {
      expect(failure(() => db.exec(as(anna), `select count(*) from ${t}`)), t).toMatch(/permission denied/);
      expect(failure(() => db.exec(as(admin), `select count(*) from ${t}`)), t).toMatch(/permission denied/);
    }
  });
});

describe('the board and the photos', () => {
  let topic: string, pic: string;
  it('a board post needs a title, a topic and a message; everyone sees it with first name and initial only', () => {
    expect(failure(() => publish(anna, { kind: 'bacheca', topic: 'ricette', title: '', body: 'ciao' }))).toMatch(/ERR_INVALID/);
    expect(failure(() => publish(anna, { kind: 'bacheca', topic: 'boh', title: 'Ciao', body: 'ciao' }))).toMatch(/ERR_INVALID/);
    topic = publish(anna, { kind: 'bacheca', topic: 'ricette', title: 'Pioppini al forno?', body: 'Quanto tempo li cuocete?', variety: 'pioppino' });
    const [p] = db.rows<Record<string, unknown>>(as(bruno), `select author_name, author_staff, mine, title, variety_name, likes, comments from community_posts('bacheca')`);
    expect(p).toEqual({ author_name: 'Anna B.', author_staff: false, mine: false, title: 'Pioppini al forno?', variety_name: 'Pioppino', likes: 0, comments: 0 });
    expect(db.value(as(anna), `select mine from community_posts(p_id => '${topic}')`)).toBe(true);
    expect(db.value(as(anna), `select author_name from community_posts(p_id => '${topic}')`)).not.toMatch(/@|Maria/);
  });
  it('a photo post needs a photo in the author\'s own folder and a tag', () => {
    expect(failure(() => publish(bruno, { kind: 'foto', tag: 'ricetta', body: 'senza foto' }))).toMatch(/ERR_INVALID/);
    expect(failure(() => publish(bruno, { kind: 'foto', tag: 'ricetta', photo: photo(anna, 'a') }))).toMatch(/ERR_FORBIDDEN/);
    expect(failure(() => publish(bruno, { kind: 'foto', tag: 'boh', photo: photo(bruno, 'a') }))).toMatch(/ERR_INVALID/);
    pic = publish(bruno, { kind: 'foto', tag: 'progressi', photo: photo(bruno, 'b'), body: 'Settimana 2 del substrato' });
    expect(db.rows(as(anna), `select author_name, tag, photo from community_posts('foto')`)).toEqual([{ author_name: 'Bruno', tag: 'progressi', photo: photo(bruno, 'b') }]);
  });
  it('the admin appears as the grower, with her first name', () => {
    publish(admin, { kind: 'bacheca', topic: 'coltivazione', title: 'Benvenuti', body: 'Qui si parla di funghi.' });
    expect(db.rows(as(anna), `select author_name, author_staff from community_posts('bacheca') where title = 'Benvenuti'`)).toEqual([{ author_name: 'Lucia', author_staff: true }]);
  });
  it('comments and likes count, once per person', () => {
    db.exec(as(bruno), `select community_comment('${topic}', '25 minuti a 200 gradi')`);
    db.exec(as(anna), `select community_comment('${topic}', 'Grazie!')`);
    expect(failure(() => db.exec(as(anna), `select community_comment('${topic}', '   ')`))).toMatch(/ERR_INVALID/);
    db.exec(as(anna), `select community_like('${pic}', true)`);
    db.exec(as(anna), `select community_like('${pic}', true)`);
    db.exec(as(admin), `select community_like('${pic}', true)`);
    expect(db.rows(as(anna), `select likes, liked from community_posts(p_id => '${pic}')`)).toEqual([{ likes: 2, liked: true }]);
    db.exec(as(anna), `select community_like('${pic}', false)`);
    expect(db.rows(as(bruno), `select likes, liked from community_posts(p_id => '${pic}')`)).toEqual([{ likes: 1, liked: false }]);
    expect(db.rows(as(bruno), `select author_name, mine, body from community_comments('${topic}')`)).toEqual([
      { author_name: 'Bruno', mine: true, body: '25 minuti a 200 gradi' },
      { author_name: 'Anna B.', mine: false, body: 'Grazie!' },
    ]);
  });
  it('only the author or the admin can delete; the photo path comes back to clean the storage', () => {
    expect(failure(() => db.exec(as(anna), `select community_remove('${pic}', null)`))).toMatch(/ERR_FORBIDDEN/);
    const extra = publish(bruno, { kind: 'foto', tag: 'acquisto', photo: photo(bruno, 'c') });
    expect(db.value(as(bruno), `select community_remove('${extra}', null)`)).toBe(photo(bruno, 'c'));
    expect(db.value(as(anna), `select count(*)::int from community_posts(p_id => '${extra}')`)).toBe(0);
  });
});

describe('reports and moderation', () => {
  let post: string, comment: string;
  beforeAll(() => {
    post = publish(bruno, { kind: 'bacheca', topic: 'chiacchiere', title: 'Offerta', body: 'Compra da me su altrosito.it' });
    comment = db.value<string>(as(bruno), `select community_comment('${post}', 'scrivimi in privato')`);
  });
  it('anyone in the community reports a post or a comment, once; only the admin reads the reports', () => {
    db.exec(as(anna), `select community_report('${post}', null, 'Pubblicità')`);
    db.exec(as(anna), `select community_report('${post}', null, 'Pubblicità di nuovo')`);
    db.exec(as(anna), `select community_report(null, '${comment}', 'Spam')`);
    expect(failure(() => db.exec(as(anna), `select community_report('${post}', null, '')`))).toMatch(/ERR_INVALID/);
    expect(failure(() => db.exec(as(anna), 'select * from community_reports_open()'))).toMatch(/ERR_FORBIDDEN/);
    const open = db.rows<{ kind: string; reporter_name: string; author_name: string }>(as(admin), 'select kind, reporter_name, author_name from community_reports_open()');
    expect(open).toEqual([
      { kind: 'bacheca', reporter_name: 'Anna B.', author_name: 'Bruno' },
      { kind: 'commento', reporter_name: 'Anna B.', author_name: 'Bruno' },
    ]);
  });
  it('a hidden post disappears for everyone but the admin and its author, and its reports close', () => {
    expect(failure(() => db.exec(as(anna), `select community_hide('${post}', null, true)`))).toMatch(/ERR_FORBIDDEN/);
    db.exec(as(admin), `select community_hide('${post}', null, true)`);
    expect(db.value(as(anna), `select count(*)::int from community_posts(p_id => '${post}')`)).toBe(0);
    expect(db.value(as(bruno), `select hidden from community_posts(p_id => '${post}')`)).toBe(true);
    expect(db.value(as(admin), `select hidden from community_posts(p_id => '${post}')`)).toBe(true);
    expect(failure(() => db.exec(as(anna), `select * from community_comments('${post}')`))).toMatch(/ERR_NOT_FOUND/);
    expect(failure(() => db.exec(as(anna), `select community_like('${post}', true)`))).toMatch(/ERR_NOT_FOUND/);
    expect(db.value(as(admin), 'select count(*)::int from community_reports_open() where comment_id is null')).toBe(0);
  });
  it('the admin closes a report without hiding anything', () => {
    const id = db.value<string>(as(admin), 'select id from community_reports_open()');
    db.exec(as(admin), `select community_report_close('${id}')`);
    expect(db.value(as(admin), 'select count(*)::int from community_reports_open()')).toBe(0);
  });
});

describe('a customer who deletes the account', () => {
  it('takes their posts, comments and likes away with them', () => {
    const mine = publish(anna, { kind: 'foto', tag: 'ricetta', photo: photo(anna, 'd') });
    db.exec(as(anna), 'select account_delete()');
    expect(db.value(as(bruno), `select count(*)::int from community_posts(p_id => '${mine}')`)).toBe(0);
    expect(db.value('super', `select count(*)::int from community_comments where author = '${anna}'`)).toBe(0);
    expect(db.value('super', `select count(*)::int from community_likes where user_id = '${anna}'`)).toBe(0);
  });
});
