// L'iscrizione dei clienti (#/registrati): nome, email, password e l'informativa.
// Chi si iscrive entra subito nella sua pagina, dove trova il libro di ricette di benvenuto.
import { useState, type FormEvent } from 'react';
import type { Repo } from '../data/repo';
import { validateSignup } from '../../../backend/supabase/functions/_shared/signup.ts';
import { errorText } from './errors';
import { Privacy } from './InterestForm';
import { ShopShell, type ShopNav } from './Shop';

export function Signup({ repo, nav }: { repo: Repo; nav: ShopNav }) {
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [privacy, setPrivacy] = useState(false);
  const [updates, setUpdates] = useState(false);
  const [trap, setTrap] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input = { ...f, privacy, updates };
    const problem = validateSignup(input);
    if (problem) { setError(problem); return; }
    if (trap) return;
    setBusy(true); setError(null);
    try { await repo.signUp(input); nav.open('#/area'); } catch (err) { setError(errorText(err)); setBusy(false); }
  }
  const field = (id: 'name' | 'email' | 'password', label: string, type: string, auto: string) => (
    <div className="iq-field">
      <label htmlFor={`su-${id}`}>{label}</label>
      <input id={`su-${id}`} type={type} value={f[id]} autoComplete={auto} maxLength={200} onChange={(e) => { setF({ ...f, [id]: e.target.value }); setError(null); }} />
    </div>
  );

  return (
    <ShopShell nav={nav}>
      <section className="shop-section iq-intro">
        <span className="shop-kicker">Iscriviti</span>
        <h1 className="shop-h2">In regalo, il libro di ricette</h1>
        <p className="shop-lead">Con l'iscrizione scarichi subito «Un fungo, una ricetta»: una ricetta vegana per ogni fungo che coltivo. E quando preordini un fungo, nella tua pagina trovi il suo libro, con almeno sette ricette.</p>
      </section>
      <form className="iq su" onSubmit={submit} noValidate aria-label="Iscrizione">
        {field('name', 'Nome e cognome', 'text', 'name')}
        {field('email', 'Email', 'email', 'email')}
        {field('password', 'Scegli una password', 'password', 'new-password')}
        <p className="iq-hint">Almeno 10 caratteri, con una lettera e un numero. Usa la stessa email dei tuoi preordini: è quella che sblocca i libri.</p>
        <div className="iq-trap" aria-hidden="true">
          <label htmlFor="su-site">Sito web</label>
          <input id="su-site" type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </div>
        <div className="iq-consents">
          <label className="iq-check">
            <input type="checkbox" checked={privacy} onChange={(e) => { setPrivacy(e.target.checked); setError(null); }} />
            <span>Ho letto l'informativa sulla privacy qui sotto. <em>Obbligatorio</em></span>
          </label>
          <details className="iq-privacy">
            <summary>Leggi l'informativa sulla privacy</summary>
            <Privacy account />
          </details>
          <label className="iq-check">
            <input type="checkbox" checked={updates} onChange={(e) => setUpdates(e.target.checked)} />
            <span>Voglio ricevere aggiornamenti via email: nuove ricette, nuovi funghi, quando si avvicina la raccolta. Posso smettere quando voglio. <em>Facoltativo</em></span>
          </label>
        </div>
        {error && <ul className="iq-problems" role="alert"><li>{error}</li></ul>}
        <div className="iq-actions">
          <button className="iq-back" type="button" onClick={() => nav.open('#/accedi')}>Ho già un account</button>
          <span className="iq-spacer" />
          <button className="shop-btn big" type="submit" disabled={busy}>{busy ? 'Un momento…' : 'Iscrivimi'}</button>
        </div>
      </form>
    </ShopShell>
  );
}
