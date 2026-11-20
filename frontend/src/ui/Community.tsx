// La community dei clienti iscritti: la bacheca (discussioni) e le foto (acquisti, ricette, progressi).
// Tutti vedono tutto e nessuno chiede l'amicizia. Un post va online subito; chiunque lo può segnalare,
// l'admin lo nasconde o lo cancella. Le regole vere le impone il database, non questa pagina.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Repo } from '../data/repo';
import {
  MAX_BODY, MAX_COMMENT, MAX_TITLE, PAGE, PHOTO_TAGS, TOPICS, ago, postProblem, tagLabel, topicLabel,
  type Comment, type PhotoTag, type Post, type PostKind, type Report, type Target, type Topic,
} from '../lib/community';
import { preparePhoto } from '../lib/image';
import type { PublicVariety } from '../lib/pricing';
import { errorText } from './errors';

type Who = { admin: boolean };

/** The board or the photos: the form to publish, then the posts, newest first. */
export function CommunityFeed({ repo, kind, who }: { repo: Repo; kind: PostKind; who: Who }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [varieties, setVarieties] = useState<PublicVariety[]>([]);

  const withPhotos = useCallback(async (list: Post[]) => {
    const paths = list.map((p) => p.photo).filter((p): p is string => !!p);
    if (!paths.length) return;
    try { const u = await repo.communityPhotoUrls(paths); setUrls((old) => ({ ...old, ...u })); } catch (e) { setError(errorText(e)); }
  }, [repo]);

  const load = useCallback(async () => {
    try {
      const list = await repo.loadPosts(kind);
      setPosts(list); setMore(list.length === PAGE); setError(null);
      void withPhotos(list);
    } catch (e) { setError(errorText(e)); }
  }, [repo, kind, withPhotos]);

  useEffect(() => { setPosts(null); void load(); }, [load]);
  useEffect(() => { repo.loadPublicCatalog().then(setVarieties, () => {}); }, [repo]);

  async function older() {
    if (!posts?.length) return;
    try {
      const list = await repo.loadPosts(kind, posts[posts.length - 1].createdAt);
      setPosts([...posts, ...list]); setMore(list.length === PAGE);
      void withPhotos(list);
    } catch (e) { setError(errorText(e)); }
  }

  const replace = (p: Post | null, id: string) => setPosts((old) => (old ? (p ? old.map((x) => (x.id === id ? p : x)) : old.filter((x) => x.id !== id)) : old));

  return (
    <div className="cm">
      <Composer repo={repo} kind={kind} varieties={varieties} onDone={load} />
      {error && <p className="books-err" role="alert">{error}</p>}
      {!posts ? <p className="books-muted">Caricamento…</p>
        : posts.length === 0 ? (
          <p className="cm-empty">{kind === 'bacheca' ? 'Ancora nessuna discussione. Apri tu la prima.' : 'Ancora nessuna foto. Pubblica tu la prima.'}</p>
        ) : (
          <ul className={kind === 'foto' ? 'cm-grid' : 'cm-list'} aria-label={kind === 'foto' ? 'Foto della community' : 'Discussioni'}>
            {posts.map((p) => (
              <li key={p.id}>
                <PostCard repo={repo} post={p} url={p.photo ? urls[p.photo] : undefined} who={who} onChange={(np) => replace(np, p.id)} />
              </li>
            ))}
          </ul>
        )}
      {more && <button className="shop-link cm-more" type="button" onClick={older}>Mostra i precedenti</button>}
    </div>
  );
}

function Composer({ repo, kind, varieties, onDone }: { repo: Repo; kind: PostKind; varieties: PublicVariety[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<Topic>('ricette');
  const [tag, setTag] = useState<PhotoTag>('ricetta');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [variety, setVariety] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function pick(f: File | undefined) {
    setError(null);
    if (!f) return;
    try {
      const b = await preparePhoto(f);
      setPhoto(b); setPreview(URL.createObjectURL(b));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const input = kind === 'bacheca'
      ? { kind, topic, title, body, variety: variety || null } as const
      : { kind, tag, body, variety: variety || null } as const;
    const problem = postProblem(input, !!photo);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      await repo.publishPost(input, kind === 'foto' ? photo : null);
      setTitle(''); setBody(''); setVariety(''); setPhoto(null); setPreview(null); setOpen(false);
      if (fileRef.current) fileRef.current.value = '';
      onDone();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <div className="cm-start">
        <button className="shop-btn" type="button" onClick={() => setOpen(true)}>{kind === 'bacheca' ? 'Apri una discussione' : 'Pubblica una foto'}</button>
      </div>
    );
  }
  return (
    <form className="cm-form" onSubmit={send} aria-label={kind === 'bacheca' ? 'Nuova discussione' : 'Nuova foto'}>
      {kind === 'bacheca' ? (
        <>
          <label className="cm-field">
            <span>Argomento</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
              {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="cm-field">
            <span>Titolo</span>
            <input type="text" value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </>
      ) : (
        <>
          <fieldset className="cm-tags">
            <legend>Che foto è?</legend>
            {PHOTO_TAGS.map((t) => (
              <label key={t.id} className={'cm-tag' + (tag === t.id ? ' on' : '')}>
                <input type="radio" name="tag" value={t.id} checked={tag === t.id} onChange={() => setTag(t.id)} />
                <b>{t.label}</b><small>{t.hint}</small>
              </label>
            ))}
          </fieldset>
          <label className="cm-field">
            <span>La foto</span>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          {preview && <img className="cm-preview" src={preview} alt="Anteprima della foto" />}
          <p className="shop-small">Prima di caricarla, la foto viene rimpicciolita e perde i dati nascosti, come la posizione GPS.</p>
        </>
      )}
      <label className="cm-field">
        <span>{kind === 'bacheca' ? 'Messaggio' : 'Racconta (facoltativo)'}</span>
        <textarea rows={kind === 'bacheca' ? 5 : 3} value={body} maxLength={MAX_BODY} onChange={(e) => setBody(e.target.value)} />
      </label>
      {varieties.length > 0 && (
        <label className="cm-field">
          <span>Che fungo? (facoltativo)</span>
          <select value={variety} onChange={(e) => setVariety(e.target.value)}>
            <option value="">Nessuno in particolare</option>
            {varieties.map((v) => <option key={v.id} value={v.id}>{v.commonName}</option>)}
          </select>
        </label>
      )}
      <p className="shop-small">Tutti gli iscritti vedranno il tuo nome e l'iniziale del cognome. Niente email o numeri di telefono nei post: per contattarmi c'è il questionario.</p>
      {error && <p className="books-err" role="alert">{error}</p>}
      <div className="book-actions">
        <button className="shop-btn" type="submit" disabled={busy}>{busy ? 'Pubblico…' : 'Pubblica'}</button>
        <button className="book-read" type="button" onClick={() => { setOpen(false); setError(null); }}>Annulla</button>
      </div>
    </form>
  );
}

function PostCard({ repo, post, url, who, onChange }: { repo: Repo; post: Post; url: string | undefined; who: Who; onChange: (p: Post | null) => void }) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<Target | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const label = post.title ?? `Foto di ${post.authorName}`;

  const refresh = async () => { const p = await repo.loadPost(post.id); onChange(p); return p; };
  async function run(f: () => Promise<unknown>) {
    setBusy(true); setError(null);
    try { await f(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function toggle() {
    if (open) { setOpen(false); return; }
    await run(async () => { setComments(await repo.loadComments(post.id)); setOpen(true); });
  }
  async function comment(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await run(async () => {
      await repo.addComment(post.id, text);
      setText(''); setComments(await repo.loadComments(post.id)); await refresh();
    });
  }

  return (
    <article className={'cm-post' + (post.kind === 'foto' ? ' photo' : '') + (post.hidden ? ' hidden' : '')} aria-label={label}>
      {post.kind === 'foto' && (
        <figure className="cm-photo">
          {url ? <img src={url} alt={post.body ? post.body.slice(0, 120) : `Foto di ${post.authorName}`} loading="lazy" /> : <div className="cm-photo-wait" aria-hidden="true" />}
          <span className="shop-badge">{tagLabel(post.tag)}</span>
        </figure>
      )}
      <div className="cm-body">
        <p className="cm-meta">
          <b>{post.authorName}</b>{post.authorStaff && <span className="cm-staff">coltivatrice</span>}
          <span> · {ago(post.createdAt)}</span>
          {post.kind === 'bacheca' && <span> · {topicLabel(post.topic)}</span>}
          {post.varietyName && <span> · {post.varietyName}</span>}
        </p>
        {post.hidden && <p className="cm-hidden-note">Nascosto: lo vedi solo tu{who.admin ? ' (admin) e chi l\'ha scritto' : ''}.</p>}
        {post.title && <h3>{post.title}</h3>}
        {post.body && <p className="cm-text">{post.body}</p>}
        <div className="cm-actions">
          <button type="button" className={'cm-like' + (post.liked ? ' on' : '')} aria-pressed={post.liked} disabled={busy || post.hidden}
            onClick={() => run(async () => { await repo.setLike(post.id, !post.liked); await refresh(); })}>
            {post.liked ? '♥' : '♡'} {post.likes > 0 ? post.likes : ''}<span className="sr-only"> mi piace</span>
          </button>
          <button type="button" className="book-read" aria-expanded={open} disabled={busy} onClick={toggle}>
            {post.kind === 'bacheca' ? (post.comments === 1 ? '1 risposta' : `${post.comments} risposte`) : (post.comments === 1 ? '1 commento' : `${post.comments} commenti`)}
          </button>
          {!post.mine && <button type="button" className="book-read" onClick={() => setReporting({ post: post.id })}>Segnala</button>}
          {who.admin && <button type="button" className="book-read" disabled={busy} onClick={() => run(async () => { await repo.hideContent({ post: post.id }, !post.hidden); await refresh(); })}>{post.hidden ? 'Mostra di nuovo' : 'Nascondi'}</button>}
          {(post.mine || who.admin) && (!confirm
            ? <button type="button" className="book-read danger" onClick={() => setConfirm(true)}>Cancella</button>
            : <>
              <button type="button" className="book-read danger" disabled={busy} onClick={() => run(async () => { await repo.removeContent({ post: post.id }); onChange(null); })}>Sì, cancella</button>
              <button type="button" className="book-read" onClick={() => setConfirm(false)}>No</button>
            </>)}
        </div>
        {reporting && <ReportForm repo={repo} target={reporting} onDone={(ok) => { setReporting(null); if (ok) setNotice('Grazie, la segnalazione è arrivata.'); }} />}
        {notice && <p className="shop-small" role="status">{notice}</p>}
        {error && <p className="books-err" role="alert">{error}</p>}
        {open && comments && (
          <div className="cm-thread">
            {comments.length > 0 && (
              <ul className="cm-comments">
                {comments.map((k) => (
                  <li key={k.id} className={k.hidden ? 'hidden' : undefined}>
                    <p className="cm-meta"><b>{k.authorName}</b>{k.authorStaff && <span className="cm-staff">coltivatrice</span>}<span> · {ago(k.createdAt)}</span>{k.hidden && <span> · nascosto</span>}</p>
                    <p className="cm-text">{k.body}</p>
                    <div className="cm-actions">
                      {!k.mine && <button type="button" className="book-read" onClick={() => setReporting({ comment: k.id })}>Segnala</button>}
                      {who.admin && <button type="button" className="book-read" disabled={busy} onClick={() => run(async () => { await repo.hideContent({ comment: k.id }, !k.hidden); setComments(await repo.loadComments(post.id)); })}>{k.hidden ? 'Mostra' : 'Nascondi'}</button>}
                      {(k.mine || who.admin) && <button type="button" className="book-read danger" disabled={busy} onClick={() => run(async () => { await repo.removeContent({ comment: k.id }); setComments(await repo.loadComments(post.id)); await refresh(); })}>Cancella</button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!post.hidden && (
              <form className="cm-reply" onSubmit={comment}>
                <label className="sr-only" htmlFor={`reply-${post.id}`}>{post.kind === 'bacheca' ? 'La tua risposta' : 'Il tuo commento'}</label>
                <textarea id={`reply-${post.id}`} rows={2} maxLength={MAX_COMMENT} value={text} placeholder={post.kind === 'bacheca' ? 'Scrivi una risposta' : 'Scrivi un commento'} onChange={(e) => setText(e.target.value)} />
                <button className="shop-btn" type="submit" disabled={busy || !text.trim()}>Invia</button>
              </form>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function ReportForm({ repo, target, onDone }: { repo: Repo; target: Target; onDone: (ok: boolean) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function send(e: FormEvent) {
    e.preventDefault();
    try { await repo.reportContent(target, reason); onDone(true); } catch (err) { setError(errorText(err)); }
  }
  return (
    <form className="cm-report" onSubmit={send} aria-label="Segnala">
      <label className="cm-field">
        <span>Cosa non va? Lo leggerà solo la coltivatrice.</span>
        <input type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {error && <p className="books-err" role="alert">{error}</p>}
      <div className="book-actions">
        <button className="shop-btn" type="submit" disabled={!reason.trim()}>Invia la segnalazione</button>
        <button className="book-read" type="button" onClick={() => onDone(false)}>Annulla</button>
      </div>
    </form>
  );
}

/** admin: the open reports, to hide what is wrong or close the report. */
export function Reports({ repo, refreshKey = 0 }: { repo: Repo; refreshKey?: number }) {
  const [list, setList] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => repo.loadReports().then((r) => { setList(r); setError(null); }, (e) => setError(errorText(e))), [repo]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const act = (f: () => Promise<void>) => f().then(load, (e) => setError(errorText(e)));
  if (!list) return <p className={error ? 'err' : 'muted'}>{error || 'Caricamento…'}</p>;
  return (
    <div className="cm-reports">
      {error && <p className="err" role="alert">{error}</p>}
      {list.length === 0 ? <p className="muted">Nessuna segnalazione aperta.</p> : (
        <ul>
          {list.map((r) => (
            <li key={r.id} className="card">
              <p className="muted">{new Date(r.createdAt).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })} · {r.reporterName} segnala {r.kind === 'commento' ? 'un commento' : r.kind === 'foto' ? 'una foto' : 'una discussione'} di <b>{r.authorName}</b></p>
              <p><b>Motivo:</b> {r.reason}</p>
              <blockquote>{r.excerpt}</blockquote>
              <div className="row">
                <button className="btn" type="button" onClick={() => act(() => repo.hideContent(r.commentId ? { comment: r.commentId } : { post: r.postId }, true))}>Nascondi</button>
                <button className="btn" type="button" onClick={() => act(() => repo.closeReport(r.id))}>Va bene così</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
