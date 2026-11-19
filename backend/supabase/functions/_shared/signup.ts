// Core of the signup Edge Function (customers who sign up on the site), free of Deno and
// Supabase imports so it can be unit-tested. index.ts wires it to Supabase Auth.
// The same checks run in the browser (frontend/src/lib/books.ts uses validateSignup) to warn before sending.
import { LOGIN_DOMAIN, validatePassword } from './username.ts';

export type SignupInput = { name: string; email: string; password: string; privacy: boolean; updates: boolean };
export type SignupUser = {
  email: string;
  password: string;
  user_metadata: { full_name: string; privacy: true; updates: boolean };
};
export type SignupDeps = {
  /** how many customers signed up in the last hour */
  recentSignups: () => Promise<number>;
  createUser: (u: SignupUser) => Promise<{ id: string }>;
};
export type Result = { status: number; body: Record<string, unknown> };

/** Above this many sign-ups in an hour, new ones wait: a small farm does not get these numbers from people. */
export const MAX_SIGNUPS_PER_HOUR = 40;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const normalizeEmail = (e: string) => (e || '').trim().toLowerCase();

/** The first problem with a sign-up, in Italian, or null. */
export function validateSignup(i: SignupInput): string | null {
  const name = (i.name || '').trim(), email = normalizeEmail(i.email);
  if (!name) return 'Scrivi il tuo nome.';
  if (name.length > 80) return 'Il nome è troppo lungo.';
  if (email.length > 200 || !EMAIL.test(email)) return "Controlla l'indirizzo email.";
  if (email.endsWith('@' + LOGIN_DOMAIN)) return 'Questo indirizzo email non si può usare.';
  const p = validatePassword(i.password);
  if (p) return p;
  if (i.privacy !== true) return "Per iscriverti devi aver letto l'informativa sulla privacy.";
  return null;
}

const bad = (error: string, status = 400): Result => ({ status, body: { error } });

export async function handleSignup(input: Record<string, unknown>, deps: SignupDeps): Promise<Result> {
  // a field people never see: only programs fill it in
  if (typeof input.website === 'string' && input.website.trim()) return bad('Iscrizione non riuscita.');
  const i: SignupInput = {
    name: String(input.name ?? ''), email: String(input.email ?? ''), password: String(input.password ?? ''),
    privacy: input.privacy === true, updates: input.updates === true,
  };
  const problem = validateSignup(i);
  if (problem) return bad(problem);
  try {
    if ((await deps.recentSignups()) >= MAX_SIGNUPS_PER_HOUR) return bad("In questo momento arrivano troppe iscrizioni: riprova tra un'ora.", 429);
    const { id } = await deps.createUser({
      email: normalizeEmail(i.email), password: i.password,
      user_metadata: { full_name: i.name.trim(), privacy: true, updates: i.updates },
    });
    return { status: 200, body: { id } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/already (been )?registered|already exists|duplicate/i.test(msg)) return bad('Con questa email sei già iscritta o iscritto: entra con la tua password.', 409);
    return bad('Iscrizione non riuscita: ' + msg, 500);
  }
}
