// La homepage pubblica: il catalogo da mostrare ai ristoratori e alle famiglie, dal telefono o dal tablet.
// Non si vende ancora: listino provvisorio, preordini e manifestazioni di interesse. Niente costi né fornitori:
// arriva solo quello che restituisce catalog_public() nel database.
// Le qualità di ogni fungo sono solo quelle che la legge permette di dire (lib/nutrition.ts).
import { useEffect, useState } from 'react';
import type { Repo } from '../data/repo';
import { eurKg, num, span } from '../lib/format';
import { BRAND } from '../lib/brand';
import { VARIED_DIET, claims } from '../lib/nutrition';
import { storyOf } from '../lib/stories';
import { daysToFirstHarvest, type PublicVariety } from '../lib/pricing';
import { errorText } from './errors';
import { ContactButton, ShopShell, type ShopNav } from './Shop';

const VENETO = 'https://www.greatitalianfoodtrade.it/funghi-e-tartufi/funghi-coltivati-italia-micoproteine/';

// Varietà che sto davvero coltivando adesso. Solo racconto: niente prezzo, disponibilità o preordine,
// niente benefici. Escono dagli altri elenchi della pagina per non comparire due volte.
const GROWING = [
  {
    id: 'hericium',
    name: "Lion's Mane",
    sci: 'Hericium erinaceus',
    other: 'criniera di leone',
    text: 'È una delle varietà che sto coltivando e documentando, dalla comparsa dei primi ciuffi alla raccolta.',
    note: "Non è in vendita. Sulla vendita del fresco ho solo un riscontro a voce dell'ASL: aspetto una risposta scritta.",
  },
];
const GROWING_IDS = new Set(GROWING.map((g) => g.id));

export function PublicCatalog({ repo, nav }: { repo: Repo; nav: ShopNav }) {
  const [items, setItems] = useState<PublicVariety[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    repo.loadPublicCatalog().then((v) => { if (alive) setItems(v); }, (e) => { if (alive) setError(errorText(e)); });
    return () => { alive = false; };
  }, [repo]);
  const hero = (items?.find((v) => v.id === 'cardoncello' && v.photo) ?? items?.find((v) => v.photo))?.photo;
  const listed = items?.filter((v) => !GROWING_IDS.has(v.id)) ?? [];
  const ready = listed.filter((v) => v.legal === 'ammesso');
  const soon = listed.filter((v) => v.legal !== 'ammesso');
  const toFunghi = () => document.getElementById('funghi')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <ShopShell nav={nav}>
      <section className="shop-hero">
        <div className="shop-hero-text">
          <span className="shop-kicker">Funghi gourmet · Cinquefrondi, Calabria</span>
          <h1>Funghi rari, coltivati per l'alta cucina.</h1>
          <p>Cardoncello, pioppino, shiitake, maitake, nameko: varietà pregiate che crescono in piccoli lotti, nel mio laboratorio della Piana. Raccolte all'alba, in cucina il giorno stesso.</p>
          <div className="shop-cta">
            <button className="shop-btn big" type="button" onClick={() => nav.open('#/interesse')}>Preordina senza impegno</button>
            <button className="shop-link" type="button" onClick={toFunghi}>Scopri la carta ↓</button>
          </div>
        </div>
        {hero && <HeroPhoto url={hero.url} page={hero.page} />}
      </section>

      <section className="shop-promises" aria-label="Perché sceglierli">
        <article>
          <span className="shop-num" aria-hidden="true">I</span>
          <h2>Raccolti all'alba, serviti in giornata</h2>
          <p>Il fungo fresco dà il meglio nelle prime ore. Raccolgo la mattina della consegna: nessun magazzino, nessun viaggio in camion.</p>
        </article>
        <article>
          <span className="shop-num" aria-hidden="true">II</span>
          <h2>Varietà rare, in piccoli lotti</h2>
          <p>Scelte per sapore e consistenza, per le cucine che cercano qualcosa di diverso dallo champignon. Circa metà dei funghi coltivati in Italia viene dal Veneto (<a href={VENETO} target="_blank" rel="noreferrer">i dati</a>): i miei crescono a pochi chilometri da te.</p>
        </article>
        <article>
          <span className="shop-num" aria-hidden="true">III</span>
          <h2>Il rigore di un laboratorio</h2>
          <p>Sono biologa molecolare: pulizia, controllo delle contaminazioni e tracciabilità sono il cuore della mia formazione. Li porto nella coltivazione.</p>
        </article>
      </section>

      <section className="shop-section shop-offers" aria-labelledby="offerte">
        <span className="shop-kicker">Quando partirà la vendita</span>
        <h2 id="offerte" className="shop-h2">Due modi per avere i miei funghi</h2>
        <div className="shop-offer-grid">
          {BRAND.offers.map((o) => (
            <article key={o.kind} className="shop-offer">
              <span className="shop-offer-who">{o.who}</span>
              <h3>{o.name}</h3>
              <p className="shop-offer-promise">{o.promise}</p>
              <ul className="shop-offer-points">{o.points.map((p) => <li key={p}>{p}</li>)}</ul>
              <p className="shop-offer-guarantee"><b>Garanzia.</b> {o.guarantee}</p>
              {o.limit && <p className="shop-offer-limit">{o.limit}</p>}
              <button className="shop-btn big" type="button" onClick={() => nav.open(`#/interesse?chi=${o.kind}`)}>{o.cta}</button>
            </article>
          ))}
        </div>
        <p className="shop-small">Sono preordini: non paghi niente e non ti impegni. Mi servono per capire quanti funghi coltivare.</p>
      </section>

      <div className="shop-notice" role="note">
        <span className="shop-tag">Listino provvisorio</span>
        <span>Raccolgo <b>preordini e manifestazioni di interesse</b>: la vendita partirà dopo la registrazione all'ASL. I prezzi sono indicativi e mi aiutano a capire cosa vi serve.</span>
      </div>

      {repo.mode === 'demo' && <p className="shop-demo">Demo: i prezzi pubblicati qui restano solo in questa pagina.</p>}
      {error && <p className="shop-err" role="alert">{error}</p>}
      {!items && !error && <p className="shop-muted">Caricamento del catalogo…</p>}
      {items && items.length === 0 && <p className="shop-muted">Il catalogo è in preparazione.</p>}

      {ready.length > 0 && (
        <section id="funghi" className="shop-section">
          <span className="shop-kicker">La carta</span>
          <h2 className="shop-h2">I funghi che coltivo</h2>
          <p className="shop-lead">Ognuno ha una storia, un carattere e un posto preciso in cucina. Le foto sono provvisorie: presto le sostituirò con quelle del mio raccolto.</p>
          <ul className="shop-grid" aria-label="Varietà">
            {ready.map((v) => <Card key={v.id} v={v} open={nav.open} />)}
          </ul>
          <p className="shop-small">{VARIED_DIET} Le indicazioni nutrizionali seguono il Reg. (CE) 1924/2006 e il Reg. (UE) 432/2012 e sono calcolate sui valori per 100 g di fungo crudo.</p>
        </section>
      )}

      {items && GROWING.some((g) => items.some((v) => v.id === g.id)) && (
        <section id="in-coltivazione" className="shop-section" aria-labelledby="coltivo-ora">
          <span className="shop-kicker">Diario di coltivazione</span>
          <h2 id="coltivo-ora" className="shop-h2">Cosa sta crescendo adesso</h2>
          <ul className="shop-grid" aria-label="Varietà in coltivazione">
            {GROWING.filter((g) => items.some((v) => v.id === g.id)).map((g) => (
              <li key={g.id} className="shop-card shop-growing">
                <div className="shop-body">
                  <h3>{g.name}</h3>
                  <p className="shop-sci"><i>{g.sci}</i><span> · {g.other}</span></p>
                  <p className="shop-story">{g.text}</p>
                  <p className="shop-small">{g.note}</p>
                  <button className="shop-link" type="button" onClick={() => nav.open('#/diario')}>Leggi il diario dei 23 giorni</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {soon.length > 0 && (
        <section id="in-arrivo" className="shop-section">
          <span className="shop-kicker">In arrivo</span>
          <h2 className="shop-h2">I funghi che vorrei portare</h2>
          <p className="shop-lead">Sono funghi che si coltivano e si cucinano in mezzo mondo, ma non sono ancora nell'elenco italiano delle specie che si possono vendere fresche. Ho chiesto all'ASL: finché non ho la risposta non li vendo. Intanto dimmi se ti interessano.</p>
          <ul className="shop-grid" aria-label="Varietà in arrivo">
            {soon.map((v) => <Card key={v.id} v={v} open={nav.open} />)}
          </ul>
        </section>
      )}

      <section className="shop-section shop-signup" aria-labelledby="iscriviti">
        <div>
          <span className="shop-kicker">In regalo</span>
          <h2 id="iscriviti" className="shop-h2">Il libro di ricette, quando ti iscrivi</h2>
          <p className="shop-lead">«Un fungo, una ricetta»: una ricetta vegana per ogni fungo. E per ogni fungo che preordini, il suo libro: almeno sette ricette, da quelle pronte in un quarto d'ora a quelle della domenica.</p>
        </div>
        <button className="shop-btn big" type="button" onClick={() => nav.open(nav.signedIn ? '#/area' : '#/registrati')}>{nav.signedIn ? 'Vai ai tuoi libri' : 'Iscriviti e scarica il libro'}</button>
      </section>

      <section className="shop-section shop-how">
        <h2 className="shop-h2">Come funziona</h2>
        <ol>
          <li><b>Scegli i funghi</b> e quanti chili ti servono a settimana.</li>
          <li><b>Dimmi i giorni</b> in cui vuoi la consegna: raccolgo due volte a settimana.</li>
          <li><b>Raccolgo e consegno</b> lo stesso giorno, con etichetta, nome scientifico e data di raccolta.</li>
        </ol>
        <div className="shop-cta">
          <button className="shop-btn big" type="button" onClick={() => nav.open('#/interesse')}>Dimmi cosa ti serve</button>
          <ContactButton className="shop-link" />
        </div>
      </section>
    </ShopShell>
  );
}

function HeroPhoto({ url, page }: { url: string; page: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <figure className="shop-hero-photo">
      <img src={url} alt="Funghi appena raccolti" onError={() => setBroken(true)} />
      <figcaption><a href={page} target="_blank" rel="noreferrer">Foto: Wikimedia Commons</a></figcaption>
    </figure>
  );
}

const SHOW_FIRST = ['Poche calorie', 'Fonte di proteine', 'Fonte di fibre'];

function Card({ v, open }: { v: PublicVariety; open: (hash: string) => void }) {
  const [broken, setBroken] = useState(false);
  const days = daysToFirstHarvest(v);
  const priced = v.list.wholesale !== null || v.list.retail !== null;
  const n = v.nutrition;
  const c = n ? claims(n.per100g) : null;
  const tags = c ? SHOW_FIRST.filter((t) => c.nutrition.includes(t)) : [];
  const vitamins = c ? c.nutrition.filter((t) => t.startsWith('Fonte di') && !SHOW_FIRST.includes(t)).map((t) => t.slice(9)) : [];
  const s = storyOf(v.id);
  const want = `#/interesse?fungo=${encodeURIComponent(v.id)}`;
  const soon = v.legal !== 'ammesso';
  return (
    <li className="shop-card">
      <figure className="shop-photo">
        {s && <span className="shop-badge">{s.badge}</span>}
        {v.photo && !broken
          ? <img src={v.photo.url} alt={`${v.commonName} (${v.scientificName})`} loading="lazy" onError={() => setBroken(true)} />
          : <div className="shop-photo-none" aria-hidden="true"><span>{v.commonName}</span><small>Foto in arrivo</small></div>}
        {v.photo && !broken && <figcaption><a href={v.photo.page} target="_blank" rel="noreferrer">Foto provvisoria · {v.photo.credit}</a></figcaption>}
      </figure>
      <div className="shop-body">
        <h3>{v.commonName}</h3>
        <p className="shop-sci"><i>{v.scientificName}</i>{v.otherNames && <span> · {v.otherNames}</span>}</p>
        {s && <p className="shop-hook">{s.hook}</p>}
        {s && <p className="shop-story">{s.story}</p>}
        <p className="shop-use"><b>In cucina.</b> {v.kitchen}</p>
        {s && <p className="shop-why"><b>Perché sceglierlo.</b> {s.why}</p>}
        {tags.length > 0 && <ul className="shop-tags" aria-label="In tavola">{tags.map((t) => <li key={t}>{t}</li>)}</ul>}
        {vitamins.length > 0 && <p className="shop-vit">Fonte di {listIt(vitamins)}.</p>}
        {n && c && (c.health.length > 0 || n.per100g.kcal !== null) && (
          <details className="shop-more">
            <summary>Valori e benefici</summary>
            <dl className="shop-values">
              {n.per100g.kcal !== null && <div><dt>Energia</dt><dd>{num(n.per100g.kcal, 0)} kcal</dd></div>}
              {n.per100g.protein !== null && <div><dt>Proteine</dt><dd>{num(n.per100g.protein)} g</dd></div>}
              {n.per100g.fiber !== null && <div><dt>Fibre</dt><dd>{num(n.per100g.fiber)} g</dd></div>}
              {n.per100g.fat !== null && <div><dt>Grassi</dt><dd>{num(n.per100g.fat)} g</dd></div>}
              {Object.entries(c.nrvPct).map(([k, pct]) => <div key={k}><dt>{NUTRIENT[k] ?? k}</dt><dd>{pct}% VNR</dd></div>)}
            </dl>
            <ul className="shop-health">{c.health.map((h) => <li key={h}>{h}</li>)}</ul>
            <p className="shop-small">Per 100 g di fungo crudo{n.approximate ? ', valori arrotondati' : ''}. VNR = valore nutritivo di riferimento giornaliero. Fonte: {n.source.url ? <a href={n.source.url} target="_blank" rel="noreferrer">{n.source.text}</a> : n.source.text}.</p>
          </details>
        )}
        {!soon && (
          <dl className="shop-facts">
            <div><dt>Prima raccolta</dt><dd>{days ? `${span(days.min, days.max)} giorni dall'ordine` : 'tempi da definire'}</dd></div>
          </dl>
        )}
        {soon ? <div className="shop-price none soon"><span>In attesa della risposta dell'ASL</span></div> : (
          <div className={'shop-price' + (priced ? '' : ' none')}>
            {priced ? (<>
              <div><span>Ristoranti</span><b>{v.list.wholesale !== null ? eurKg(v.list.wholesale) : '—'}</b></div>
              <div><span>Privati</span><b>{v.list.retail !== null ? eurKg(v.list.retail) : '—'}</b></div>
              <small>prezzo provvisorio</small>
            </>) : <span>Prezzo in definizione</span>}
          </div>
        )}
        <a className="shop-btn shop-want-btn" href={want} aria-label={`${soon ? 'Mi interessa' : 'Preordina'} ${v.commonName}`} onClick={(e) => { e.preventDefault(); open(want); }}>{soon ? 'Mi interessa: avvisami' : 'Lo voglio: preordina'}</a>
      </div>
    </li>
  );
}

const NUTRIENT: Record<string, string> = {
  potassium: 'Potassio', phosphorus: 'Fosforo', copper: 'Rame', selenium: 'Selenio', niacin: 'Vitamina B3',
  riboflavin: 'Vitamina B2', pantothenic: 'Vitamina B5', folate: 'Folato', b6: 'Vitamina B6',
};

/** "a, b e c" */
function listIt(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}
