import { describe, it, expect } from 'vitest';
import { ago, displayName, postProblem } from './community';

describe('the name shown in the community', () => {
  it('is the first name and the initial of the surname, like _community_name() in the database', () => {
    expect(displayName('Anna Maria Bianchi', false)).toBe('Anna B.');
    expect(displayName('  bruno   neri ', false)).toBe('bruno N.');
    expect(displayName('Bruno', false)).toBe('Bruno');
    expect(displayName('Lucia De Mojà', true)).toBe('Lucia');
  });
});

describe('a post before it is sent', () => {
  it('needs a title and a message on the board, a photo in the feed', () => {
    expect(postProblem({ kind: 'bacheca', topic: 'ricette', title: ' ', body: 'x', variety: null }, false)).toBe('Scrivi un titolo.');
    expect(postProblem({ kind: 'bacheca', topic: 'ricette', title: 'T', body: ' ', variety: null }, false)).toBe('Scrivi il messaggio.');
    expect(postProblem({ kind: 'bacheca', topic: 'ricette', title: 'x'.repeat(121), body: 'x', variety: null }, false)).toMatch(/troppo lungo/);
    expect(postProblem({ kind: 'bacheca', topic: 'ricette', title: 'T', body: 'x', variety: null }, false)).toBeNull();
    expect(postProblem({ kind: 'foto', tag: 'ricetta', body: '', variety: null }, false)).toBe('Scegli una foto.');
    expect(postProblem({ kind: 'foto', tag: 'ricetta', body: '', variety: null }, true)).toBeNull();
  });
});

describe('how long ago', () => {
  const now = Date.UTC(2026, 10, 20, 12);
  it('speaks plainly', () => {
    expect(ago(now - 10_000, now)).toBe('adesso');
    expect(ago(now - 5 * 60_000, now)).toBe('5 min fa');
    expect(ago(now - 3_600_000, now)).toBe("un'ora fa");
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 ore fa');
    expect(ago(now - 30 * 3_600_000, now)).toBe('ieri');
    expect(ago(Date.UTC(2026, 9, 3, 12), now)).toBe('3 ottobre');
  });
});
