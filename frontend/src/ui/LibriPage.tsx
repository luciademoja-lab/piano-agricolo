// Scheda Libri (staff): tutti i libri di ricette come li vedono i clienti, e (solo admin) chi si è iscritto.
import { useEffect, useState } from 'react';
import type { Repo } from '../data/repo';
import type { Customer } from '../lib/books';
import { errorText } from './errors';
import { Books } from './Books';
import '../shop.css';

const day = (t: number) => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Rome' });

export function LibriPage({ repo, isAdmin, refreshKey }: { repo: Repo; isAdmin: boolean; refreshKey: number }) {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    repo.loadCustomers().then((c) => { if (alive) { setCustomers(c); setError(null); } }, (e) => { if (alive) setError(errorText(e)); });
    return () => { alive = false; };
  }, [repo, isAdmin, refreshKey]);

  return (
    <div className="libri">
      <section className="panel">
        <div className="panel-head">
          <div><div className="eyebrow">Per chi si iscrive e per chi preordina</div><h2>Libri di ricette</h2></div>
          <a className="btn" href="#/registrati">Apri la pagina di iscrizione</a>
        </div>
        <p className="note">Chi si iscrive al sito scarica il libro di benvenuto (una ricetta per fungo). Il libro di un fungo si apre a chi lo preordina dal questionario con la stessa email. Tu li vedi tutti aperti. Le ricette sono vegane, scritte per questi libri e non ancora provate in cucina: provale e dimmi cosa correggere.</p>
        <div className="shop libri-books"><Books repo={repo} staff refreshKey={refreshKey} /></div>
      </section>
      {isAdmin && (
        <section className="panel">
          <div className="panel-head"><div><div className="eyebrow">Solo admin · dati personali</div><h2>Iscritti</h2></div></div>
          {error && <p className="err" role="alert">{error}</p>}
          {customers && customers.length === 0 && <p className="empty">Nessun iscritto, per ora.</p>}
          {customers && customers.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Persona</th><th>Iscritta/o il</th><th>Aggiornamenti</th><th>Libri sbloccati</th><th /></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td>{c.fullName}<span className="sub mono">{c.email}</span></td>
                      <td>{day(c.createdAt)}</td>
                      <td>{c.updatesAt ? <span className="pill admin">sì</span> : <span className="pill">no</span>}</td>
                      <td className="num">{c.books}</td>
                      <td><button className="btn small" type="button" onClick={() => { if (window.confirm(`Cancellare l'iscrizione di ${c.fullName}?`)) repo.deleteCustomer(c.id).catch((e) => setError(errorText(e))); }}>Cancella</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="note">Le email di questa lista non sono verificate: nessuna email di conferma parte all'iscrizione. Scrivi solo a chi ha detto sì agli aggiornamenti.</p>
        </section>
      )}
    </div>
  );
}
