// I libri di ricette di chi è entrato: quello di benvenuto e uno per ogni fungo. Un libro sbloccato
// si legge qui o si scarica in PDF; uno chiuso dice come sbloccarlo (preordinando quel fungo).
import { useEffect, useState } from 'react';
import type { Repo } from '../data/repo';
import { GENERAL, bookFileName, bookSubtitle, bookTitle, checkBook, recipeMeta, type BookInfo, type Recipe } from '../lib/books';
import { storyOf } from '../lib/stories';
import { errorText } from './errors';

export function Books({ repo, staff, refreshKey = 0, onPreorder }: { repo: Repo; staff: boolean; refreshKey?: number; onPreorder?: (varietyId: string) => void }) {
  const [books, setBooks] = useState<BookInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; recipes: Recipe[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo.loadBooks().then((b) => { if (alive) { setBooks(b); setError(null); } }, (e) => { if (alive) setError(errorText(e)); });
    return () => { alive = false; };
  }, [repo, refreshKey]);

  async function run(b: BookInfo, what: 'read' | 'pdf') {
    setBusy(`${what}:${b.id}`); setError(null);
    try {
      const recipes = await repo.loadBook(b.id);
      if (what === 'read') { setOpen(open?.id === b.id ? null : { id: b.id, recipes }); return; }
      const { bookPdf } = await import('./bookPdf');
      const url = URL.createObjectURL(await bookPdf(b, recipes));
      const a = document.createElement('a');
      a.href = url; a.download = bookFileName(b);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(errorText(e)); } finally { setBusy(null); }
  }

  if (!books) return <p className={error ? 'books-err' : 'books-muted'} role={error ? 'alert' : undefined}>{error || 'Caricamento dei libri…'}</p>;
  if (books.length === 0) return <p className="books-muted">I libri di ricette sono in preparazione.</p>;
  return (
    <div className="books">
      {error && <p className="books-err" role="alert">{error}</p>}
      <ul className="books-list" aria-label="Libri di ricette">
        {books.map((b) => {
          const s = b.id === GENERAL ? null : storyOf(b.id);
          return (
            <li key={b.id} className={'book' + (b.unlocked ? '' : ' locked') + (b.id === GENERAL ? ' general' : '')}>
              <div className="book-head">
                <span className="book-kicker">{b.id === GENERAL ? 'Il libro di benvenuto' : s?.badge ?? 'Il libro del fungo'}</span>
                <h3>{bookTitle(b)}</h3>
                <p>{bookSubtitle(b)}</p>
              </div>
              {b.unlocked ? (
                <div className="book-actions">
                  <button className="shop-btn" type="button" disabled={busy !== null} aria-label={`Scarica il PDF: ${bookTitle(b)}`} onClick={() => run(b, 'pdf')}>{busy === `pdf:${b.id}` ? 'Preparo il PDF…' : 'Scarica il PDF'}</button>
                  <button className="book-read" type="button" disabled={busy !== null} aria-expanded={open?.id === b.id} aria-label={`Leggi qui: ${bookTitle(b)}`} onClick={() => run(b, 'read')}>{open?.id === b.id ? 'Chiudi' : 'Leggi qui'}</button>
                </div>
              ) : (
                <div className="book-actions">
                  <span className="book-lock">Si sblocca con il preordine</span>
                  {onPreorder && <button className="book-read" type="button" aria-label={`Preordina ${b.mushroom}`} onClick={() => onPreorder(b.id)}>Preordina {b.mushroom} →</button>}
                </div>
              )}
              {open?.id === b.id && <Reader book={b} recipes={open.recipes} staff={staff} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Reader({ book, recipes, staff }: { book: BookInfo; recipes: Recipe[]; staff: boolean }) {
  const problems = staff && book.id !== GENERAL ? checkBook(recipes) : [];
  return (
    <div className="book-reader">
      {problems.length > 0 && <ul className="books-err" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {recipes.map((r) => (
        <details key={r.id} className="recipe">
          <summary><span>{book.id === GENERAL ? `${r.mushroom}: ` : ''}{r.title}</span><small>{recipeMeta(r)}</small></summary>
          {r.intro && <p className="recipe-intro">{r.intro}</p>}
          <h4>Ingredienti</h4>
          <ul>{r.ingredients.map((x) => <li key={x}>{x}</li>)}</ul>
          <h4>Preparazione</h4>
          <ol>{r.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          {r.tip && <p className="recipe-tip"><b>Il consiglio.</b> {r.tip}</p>}
        </details>
      ))}
    </div>
  );
}
