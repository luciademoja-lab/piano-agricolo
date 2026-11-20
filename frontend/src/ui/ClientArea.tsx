// La pagina di chi si è iscritto (ruolo cliente), in tre parti:
//   #/area    -> i suoi ordini, i suoi libri di ricette, la sua iscrizione
//   #/bacheca -> le discussioni della community
//   #/foto    -> le foto della community: acquisti, ricette, progressi dei substrati
// Del piano agricolo non vede niente: glielo impedisce il database, non solo questa pagina.
// L'admin vede bacheca e foto con la stessa pagina, con in più i pulsanti per moderare.
import { useEffect, useState } from 'react';
import type { Profile, Repo } from '../data/repo';
import type { Account } from '../lib/books';
import { ORDER_STATUS, type Order } from '../lib/community';
import { errorText } from './errors';
import { Books } from './Books';
import { CommunityFeed } from './Community';
import { ShopShell, type ShopNav } from './Shop';

export type AreaSection = 'area' | 'bacheca' | 'foto';
/** #/bacheca and #/foto; anything else is the customer's own page. */
export function areaSection(hash: string): AreaSection {
  const first = decodeURIComponent(hash.replace(/^#/, '')).replace(/^\//, '').split(/[/?]/)[0];
  return first === 'bacheca' || first === 'foto' ? first : 'area';
}

export function useSection(): AreaSection {
  const [section, setSection] = useState(() => areaSection(location.hash));
  useEffect(() => {
    const on = () => setSection(areaSection(location.hash));
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('popstate', on); };
  }, []);
  return section;
}

function AreaTabs({ section, nav, admin }: { section: AreaSection; nav: ShopNav; admin: boolean }) {
  const tab = (hash: string, id: AreaSection, label: string) => (
    <a href={hash} aria-current={section === id ? 'page' : undefined} onClick={(e) => { e.preventDefault(); nav.open(hash); window.dispatchEvent(new PopStateEvent('popstate')); }}>{label}</a>
  );
  return (
    <nav className="area-tabs" aria-label="La tua area">
      {admin ? <a href="#/panoramica">← Torna al piano</a> : tab('#/area', 'area', 'La mia pagina')}
      {tab('#/bacheca', 'bacheca', 'Bacheca')}
      {tab('#/foto', 'foto', 'Foto')}
    </nav>
  );
}

const INTRO: Record<'bacheca' | 'foto', { kicker: string; title: string; lead: string }> = {
  bacheca: { kicker: 'La community', title: 'La bacheca', lead: 'Domande, consigli e ricette tra chi cucina i miei funghi. Qui siamo tutti amici: quello che scrivi lo leggono tutti gli iscritti.' },
  foto: { kicker: 'La community', title: 'Le vostre foto', lead: 'I funghi appena arrivati, i piatti che ne avete fatto e, quando ci saranno i substrati da coltivare in casa, i vostri progressi settimana dopo settimana.' },
};

export function ClientArea({ repo, me, nav }: { repo: Repo; me: Profile; nav: ShopNav }) {
  const section = useSection();
  const admin = me.role === 'admin';
  return (
    <ShopShell nav={nav}>
      <AreaTabs section={section} nav={nav} admin={admin} />
      {section === 'area' && !admin ? <MyPage repo={repo} me={me} nav={nav} /> : (
        <>
          <section className="shop-section iq-intro">
            <span className="shop-kicker">{INTRO[section === 'foto' ? 'foto' : 'bacheca'].kicker}</span>
            <h1 className="shop-h2">{INTRO[section === 'foto' ? 'foto' : 'bacheca'].title}</h1>
            <p className="shop-lead">{INTRO[section === 'foto' ? 'foto' : 'bacheca'].lead}</p>
          </section>
          <section className="shop-section">
            <CommunityFeed key={section} repo={repo} kind={section === 'foto' ? 'foto' : 'bacheca'} who={{ admin }} />
          </section>
        </>
      )}
    </ShopShell>
  );
}

function MyPage({ repo, me, nav }: { repo: Repo; me: Profile; nav: ShopNav }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    repo.loadAccount().then((a) => { if (alive) setAccount(a); }, () => {});
    repo.loadMyOrders().then((o) => { if (alive) setOrders(o); }, (e) => { if (alive) setError(errorText(e)); });
    return () => { alive = false; };
  }, [repo]);
  const first = me.fullName.trim().split(/\s+/)[0];

  return (
    <>
      <section className="shop-section iq-intro">
        <span className="shop-kicker">La tua pagina</span>
        <h1 className="shop-h2">Ciao {first}</h1>
        <p className="shop-lead">Qui trovi i tuoi preordini e i tuoi libri di ricette. Il catalogo completo è nella pagina <a href="#/catalogo" onClick={(e) => { e.preventDefault(); nav.open('#/catalogo'); }}>Funghi</a>.</p>
      </section>

      <section className="shop-section" aria-labelledby="my-orders">
        <span className="shop-kicker">I tuoi ordini</span>
        <h2 className="shop-h2" id="my-orders">I tuoi preordini</h2>
        {!orders ? <p className={error ? 'books-err' : 'books-muted'}>{error || 'Caricamento…'}</p>
          : orders.length === 0 ? (
            <div className="orders-empty">
              <p className="shop-lead">Non hai ancora preordinato niente{account ? <> con <b>{account.email}</b></> : ''}. Il preordine non ti impegna e sblocca il libro di ricette di ogni fungo che scegli.</p>
              <button className="shop-btn" type="button" onClick={() => nav.open('#/interesse')}>Preordina senza impegno</button>
            </div>
          ) : (
            <ul className="orders" aria-label="I tuoi preordini">
              {orders.map((o) => (
                <li key={o.id} className="order">
                  <div className="order-head">
                    <span className="order-date">{new Date(o.createdAt).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' })}</span>
                    <span className={'order-status ' + o.status}>{ORDER_STATUS[o.status]}</span>
                  </div>
                  <ul className="order-items">
                    {o.items.map((it, i) => <li key={i}><span>{it.label}</span><b>{it.kg.toLocaleString('it-IT')} kg</b></li>)}
                  </ul>
                  <p className="shop-small">Consegna {o.frequency}{o.note ? ` · ${o.note}` : ''}</p>
                </li>
              ))}
            </ul>
          )}
        {orders && orders.length > 0 && <p className="shop-small">Per cambiare un preordine, mandane uno nuovo dal questionario: vale l'ultimo.</p>}
      </section>

      <section className="shop-section" aria-labelledby="my-books">
        <span className="shop-kicker">Le tue ricette</span>
        <h2 className="shop-h2" id="my-books">I tuoi libri</h2>
        <p className="shop-lead">Il libro di benvenuto è già tuo. Il libro di ogni fungo si apre quando lo preordini con la stessa email dell'iscrizione{account ? <> (<b>{account.email}</b>)</> : ''}.</p>
        <Books repo={repo} staff={false} onPreorder={(id) => nav.open(`#/interesse?fungo=${encodeURIComponent(id)}`)} />
      </section>

      <section className="shop-section area-account" aria-label="La tua iscrizione">
        <h2 className="shop-h2">La tua iscrizione</h2>
        <p className="shop-small">{me.fullName}{account ? ` · ${account.email}` : ''}</p>
        <div className="book-actions">
          <button className="book-read" type="button" onClick={() => { void repo.signOut(); nav.open('#/catalogo'); }}>Esci</button>
          {!confirm
            ? <button className="book-read danger" type="button" onClick={() => setConfirm(true)}>Cancella la mia iscrizione</button>
            : (<>
              <span className="shop-small">Cancello il tuo account, i tuoi consensi e tutto quello che hai pubblicato nella community. Sei sicura o sicuro?</span>
              <button className="book-read danger" type="button" onClick={() => { repo.deleteMyAccount().then(() => nav.open('#/catalogo'), (e) => setError(errorText(e))); }}>Sì, cancella</button>
              <button className="book-read" type="button" onClick={() => setConfirm(false)}>No</button>
            </>)}
        </div>
      </section>
    </>
  );
}
