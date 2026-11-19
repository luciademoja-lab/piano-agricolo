// La pagina di chi si è iscritto (ruolo cliente): i suoi libri di ricette e la sua iscrizione.
// Del piano agricolo non vede niente: glielo impedisce il database, non solo questa pagina.
import { useEffect, useState } from 'react';
import type { Profile, Repo } from '../data/repo';
import type { Account } from '../lib/books';
import { errorText } from './errors';
import { Books } from './Books';
import { ShopShell, type ShopNav } from './Shop';

export function ClientArea({ repo, me, nav }: { repo: Repo; me: Profile; nav: ShopNav }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let alive = true; repo.loadAccount().then((a) => { if (alive) setAccount(a); }, () => {}); return () => { alive = false; }; }, [repo]);
  const first = me.fullName.trim().split(/\s+/)[0];

  return (
    <ShopShell nav={nav}>
      <section className="shop-section iq-intro">
        <span className="shop-kicker">La tua pagina</span>
        <h1 className="shop-h2">Ciao {first}, ecco i tuoi libri</h1>
        <p className="shop-lead">Il libro di benvenuto è già tuo. Il libro di ogni fungo si apre quando lo preordini con la stessa email dell'iscrizione{account ? <> (<b>{account.email}</b>)</> : ''}.</p>
      </section>
      <section className="shop-section">
        <Books repo={repo} staff={false} onPreorder={(id) => nav.open(`#/interesse?fungo=${encodeURIComponent(id)}`)} />
      </section>
      <section className="shop-section area-account" aria-label="La tua iscrizione">
        <h2 className="shop-h2">La tua iscrizione</h2>
        <p className="shop-small">{me.fullName}{account ? ` · ${account.email}` : ''}</p>
        {error && <p className="books-err" role="alert">{error}</p>}
        <div className="book-actions">
          <button className="book-read" type="button" onClick={() => { void repo.signOut(); nav.open('#/catalogo'); }}>Esci</button>
          {!confirm
            ? <button className="book-read danger" type="button" onClick={() => setConfirm(true)}>Cancella la mia iscrizione</button>
            : (<>
              <span className="shop-small">Cancello il tuo account e i tuoi consensi. Sei sicura o sicuro?</span>
              <button className="book-read danger" type="button" onClick={() => { repo.deleteMyAccount().then(() => nav.open('#/catalogo'), (e) => setError(errorText(e))); }}>Sì, cancella</button>
              <button className="book-read" type="button" onClick={() => setConfirm(false)}>No</button>
            </>)}
        </div>
      </section>
    </ShopShell>
  );
}
