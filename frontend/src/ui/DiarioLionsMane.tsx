// Il diario del primo Lion's Mane: il racconto di un ciclo intero, con le foto vere e i numeri veri.
// Regole: nessuna indicazione sulla salute (Reg. CE 1924/2006), nessuna vendita del fresco finché l'ASL
// non risponde per iscritto, e niente che faccia passare Lucia per un'esperta. La forza è l'onestà.
import { ShopShell, type ShopNav } from './Shop';

type Shot = { src: string; alt: string; caption: string };

const DAYS: ReadonlyArray<{ day: string; date: string; title: string; text: string; shot?: Shot }> = [
  {
    day: 'Giorno 0',
    date: '26 novembre',
    title: 'Un blocco di segatura, e basta',
    text:
      "Arriva un parallelepipedo bianco da 2,6 chili, chiuso in un sacchetto. Dentro non c'è un fungo: c'è il micelio, la parte viva, che ha già mangiato tutta la segatura. Lo apro con un taglio diagonale sul lato e lo metto in cantina, sotto una tenda di plastica per tenere l'aria umida. Poi si aspetta.",
    shot: { src: '/diario/01-blocco.jpg', alt: 'Il blocco di substrato colonizzato dal micelio, sotto la tenda', caption: 'Il blocco il giorno del taglio. L’85% di umidità, misurato mezz’ora dopo.' },
  },
  {
    day: 'Giorno 13',
    date: '9 dicembre',
    title: 'Non è una criniera. È un corallo.',
    text:
      "Spuntano i primi ciuffi, ma sbagliati: rametti sottili e separati, invece di una massa compatta. Si chiama corallizzazione, e vuol dire una cosa sola: troppa anidride carbonica. La mia tenda era troppo chiusa. In più la cantina era scesa a 13 gradi, contro i 15–28 consigliati, e il fungo cresceva al rallentatore. Qualche giorno dopo è comparsa anche una sfumatura rosa, che è una risposta allo stress e non fa danno.",
    shot: { src: '/diario/02-primi-ciuffi.jpg', alt: 'Primi ciuffi del fungo, cresciuti a forma di corallo', caption: 'Giorno 13: la forma sbagliata. L’errore era mio, non suo.' },
  },
  {
    day: 'Giorno 15',
    date: '11 dicembre',
    title: 'Cambio tutto: più aria, meno luce',
    text:
      "La tentazione è raccogliere subito e salvare il salvabile. Invece guardo cosa fanno i coltivatori che ne sanno più di me: lasciano respirare il blocco e aspettano. Tolgo la plastica per quasi tutto il giorno, sollevo la busta più volte, porto il blocco all'aperto quando posso. Decido di dargli una settimana.",
    shot: { src: '/diario/03-corallo.jpg', alt: 'Il fungo con la sfumatura rosa, prima del recupero', caption: 'La sfumatura rosa: stress da luce e freddo, innocua.' },
  },
  {
    day: 'Giorno 16',
    date: '11 dicembre',
    title: 'Cresce lungo tutto il taglio',
    text:
      "Il Lion's Mane non esce da un punto solo: segue la ferita. Avevo fatto un taglio lungo e diagonale, e lui ha risposto allineando lobi su tutta la sua lunghezza, come perle su un filo. È bello, ma disperde: l'energia del blocco si divide in tante teste invece di concentrarsi in una.",
    shot: { src: '/diario/04-lungo-il-taglio.jpg', alt: 'I lobi allineati lungo tutto il taglio del sacchetto', caption: 'Giorno 16: un lobo per ogni tratto del taglio.' },
  },
  {
    day: 'Giorno 19',
    date: '15 dicembre',
    title: 'Il corallo si riempie',
    text:
      "L'attesa ha funzionato. I rametti separati si sono riempiti di tessuto nuovo, bianco e denso, e si sono chiusi in lobi tondi come pompon. Alla luce del giorno il colore è bianco pieno. Sulla superficie compare il velluto: sono gli aculei, i denti che danno il nome al fungo.",
    shot: { src: '/diario/05-pompon.jpg', alt: 'I lobi pieni e tondi, bianchi, allineati sul blocco', caption: 'Giorno 19: la stessa pianta di sei giorni prima.' },
  },
  {
    day: 'Giorno 21',
    date: '17 dicembre',
    title: 'Gli aculei scendono',
    text:
      "Si raccoglie guardando i denti, non la grandezza. Finché sono corti, il fungo cresce ancora. Quando si allungano e cominciano a pendere verso il basso, è pronto: dopo quel punto scurisce e il sapore diventa amaro. Le guide dei coltivatori parlano di circa mezzo centimetro.",
    shot: { src: '/diario/06-aculei.jpg', alt: 'Gli aculei bianchi che pendono sotto i lobi', caption: 'Gli aculei sotto i lobi: il segnale che il tempo è finito.' },
  },
  {
    day: 'Giorno 23',
    date: '19 dicembre',
    title: '381 grammi',
    text:
      "Taglio alla base con un coltello pulito e peso: 381 grammi da un blocco di 2,6 chili, in ventitré giorni. Il fornitore indica, sulle balle professionali da 4,5 chili, un primo raccolto tra gli 800 grammi e il chilo e mezzo: in proporzione io sono sotto. Con un corallo da recuperare e una cantina a 13 gradi, me lo aspettavo. È il mio primo numero vero, e adesso ho qualcosa da battere.",
  },
  {
    day: 'Giorno 24',
    date: '20 dicembre',
    title: 'In cucina sbaglio di nuovo',
    text:
      "Lo condisco con olio, sale, rosmarino e aceto balsamico, e lo lascio marinare un giorno. Errore. La carne del Lion's Mane è una spugna: assorbe tutto e non smette, e il balsamico copre un sapore che è delicato e dolce, più vicino al crostaceo che al fungo. La prossima volta: padella calda, niente condimento, quattro minuti per lato senza toccarlo, e sale e olio solo alla fine.",
    shot: { src: '/diario/07-condito.jpg', alt: 'I pezzi di fungo conditi con olio, sale, rosmarino e aceto balsamico', caption: 'Il condimento di troppo. La crosta, però, era giusta.' },
  },
  {
    day: 'E adesso',
    date: '',
    title: 'Secondo raccolto',
    text:
      "Il blocco è ancora vivo e può fruttificare di nuovo. Questa volta ho stretto il taglio con del nastro alle estremità e l'ho allargato al centro: un'apertura sola, per avere una palla unica invece di una fila di lobi. E aria dal primo giorno. Un secondo raccolto rende di solito tra un terzo e metà del primo. Lo scopriremo insieme.",
    shot: { src: '/diario/08-cotto.jpg', alt: 'I pezzi di fungo cotti, dorati, in una teglia di terracotta', caption: 'Il primo raccolto, in tavola.' },
  },
];

export function DiarioLionsMane({ nav }: { nav: ShopNav }) {
  return (
    <ShopShell nav={nav}>
      <section className="shop-hero about">
        <div className="shop-hero-text">
          <span className="shop-kicker">Diario di coltivazione</span>
          <h1>Ventitré giorni con un Lion&rsquo;s&nbsp;Mane</h1>
          <p>
            Il primo fungo che ho coltivato. È cresciuto storto, l&rsquo;ho quasi raccolto troppo presto,
            e alla fine l&rsquo;ho condito male. Qui c&rsquo;è tutto, foto per foto, con i numeri veri.
          </p>
        </div>
      </section>

      <section className="shop-section dm-intro">
        <p className="shop-lead">
          <i>Hericium erinaceus</i>, criniera di leone. Una cascata di aculei bianchi che si taglia come
          un pane e in padella si scurisce come poche altre cose vegetali. Non lo vendo: lo sto imparando,
          e intanto lo racconto.
        </p>
        <ul className="dm-facts">
          <li><b>2,6 kg</b><span>il blocco di partenza</span></li>
          <li><b>23 giorni</b><span>dal taglio al raccolto</span></li>
          <li><b>381 g</b><span>primo raccolto</span></li>
          <li><b>13 °C</b><span>la cantina, d&rsquo;inverno</span></li>
        </ul>
      </section>

      <ol className="dm-days">
        {DAYS.map((d) => (
          <li key={d.day + d.title} className="dm-day">
            <div className="dm-text">
              <p className="dm-when"><b>{d.day}</b>{d.date && <span>{d.date}</span>}</p>
              <h2>{d.title}</h2>
              <p>{d.text}</p>
            </div>
            {d.shot && (
              <figure className="dm-fig">
                <img src={d.shot.src} alt={d.shot.alt} loading="lazy" width={1200} height={900} />
                <figcaption>{d.shot.caption}</figcaption>
              </figure>
            )}
          </li>
        ))}
      </ol>

      <section className="shop-section dm-end">
        <h2 className="shop-h2">Cosa ho imparato, in quattro righe</h2>
        <ul className="shop-method">
          <li><b>L&rsquo;umidità non basta: serve aria.</b> Il corallo nasce dall&rsquo;anidride carbonica ferma attorno al blocco.</li>
          <li><b>Il freddo non ferma, rallenta.</b> A 13 gradi il ciclo si è allungato di una settimana buona.</li>
          <li><b>Si raccoglie guardando gli aculei,</b> non la dimensione del fungo.</li>
          <li><b>In cucina non si marina.</b> Padella calda, pochissimo, e il condimento alla fine.</li>
        </ul>
        <p className="shop-honest">
          Non sono un&rsquo;esperta di funghi: è il mio primo ciclo, e quello che leggi è quello che è successo.
          Il Lion&rsquo;s Mane non è in vendita: sulla vendita del fresco ho per ora solo un riscontro a voce
          dell&rsquo;ASL e aspetto una risposta scritta. Se vuoi essere avvisata quando parto, lascia un
          preordine senza impegno.
        </p>
        <div className="shop-cta">
          <button className="shop-btn big" type="button" onClick={() => nav.open('#/interesse')}>Preordina senza impegno</button>
          <button className="shop-link" type="button" onClick={() => nav.open('#/catalogo')}>Vedi gli altri funghi</button>
        </div>
        <p className="dm-credit">Le foto di questa pagina sono mie, scattate durante il ciclo: è il mio fungo, non una foto di repertorio. Solo lo sfondo è stato sostituito.</p>
      </section>
    </ShopShell>
  );
}
