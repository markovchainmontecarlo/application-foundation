import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createAuthClient } from 'better-auth/react';
import { usernameClient } from 'better-auth/client/plugins';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { Button, Input } from '@application-foundation/shared-ui';
const auth = createAuthClient({ plugins: [usernameClient()] });

/** Verified account whose protected product data each query cache may hold (null: anonymous). */
const cacheOwners = new WeakMap<QueryClient, string | null>();

function discardProtectedState(cache: QueryClient) {
  // Cancel first so in-flight responses for the previous identity are dropped, not stored.
  void cache.cancelQueries();
  cache.clear();
}

/**
 * Native session state plus sign-out. Whenever the verified account changes — local
 * sign-out, sign-out or sign-in in another tab, expiry or revocation noticed on refetch —
 * every cached product query is cancelled and cleared before the new state is reported, so
 * protected data from the previous identity, including late responses, cannot render.
 * While that switch is in progress the hook reports `isPending`.
 *
 * `isPending` covers only the first session load and identity switches. Better Auth also
 * marks an anonymous session refetch (after registration, sign-in or a focus refresh) as
 * pending; reporting that would unmount the account form and discard its feedback, so the
 * last settled anonymous state stays in place until the refetch resolves.
 */
export function useAccountSession() {
  const native = auth.useSession();
  const settled = useRef(false);
  if (!native.isPending) settled.current = true;
  const { data } = native;
  const isPending = native.isPending && !settled.current;
  const cache = useQueryClient();
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const userId = data?.user.id ?? null;
  const switching =
    !isPending && cacheOwners.has(cache) && cacheOwners.get(cache) !== userId;
  useLayoutEffect(() => {
    if (isPending) return;
    if (!cacheOwners.has(cache)) cacheOwners.set(cache, userId);
    else if (cacheOwners.get(cache) !== userId) {
      cacheOwners.set(cache, userId);
      discardProtectedState(cache);
    }
    if (switching) rerender();
  }, [cache, isPending, userId, switching]);
  return {
    session:
      data && !switching
        ? {
            userId: data.user.id,
            name: data.user.name,
            email: data.user.email,
          }
        : null,
    isPending: isPending || switching,
    async signOut() {
      await auth.signOut();
      discardProtectedState(cache);
    },
  };
}

export type AccountSession = ReturnType<typeof useAccountSession>;

/**
 * Shows `children(account)` to a signed-in person and the account form to anyone else,
 * without page chrome beyond a centered column, so products keep their own frame.
 */
export function AccountGate({
  children,
}: {
  children: (account: AccountSession) => React.ReactNode;
}) {
  const account = useAccountSession();
  if (account.isPending) return <p role="status">Loading account…</p>;
  if (account.session) return children(account);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <AccountForm />
    </main>
  );
}

/**
 * Sign-in, registration, recovery and reset form without page chrome. Products place it
 * in their own layout. `returnUrl` is where verification/reset links return (default:
 * the site origin).
 */
export function AccountForm({
  className = 'max-w-md rounded-xl border bg-card p-6',
  returnUrl,
}: {
  className?: string;
  returnUrl?: string;
}) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset'>(
    'signin',
  );
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const token = new URLSearchParams(window.location.search).get('token');
  const activeMode = token ? 'reset' : mode;
  const destination = returnUrl ?? window.location.origin;
  useEffect(() => {
    if (message?.error) messageRef.current?.focus();
  }, [message]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') || '');
    const password = String(data.get('password') || '');
    try {
      const result =
        activeMode === 'signup'
          ? await auth.signUp.email({
              email,
              password,
              name: String(data.get('name')),
              username: String(data.get('username')),
              callbackURL: destination,
            })
          : activeMode === 'forgot'
            ? await auth.requestPasswordReset({
                email,
                redirectTo: destination,
              })
            : activeMode === 'reset'
              ? await auth.resetPassword({
                  newPassword: password,
                  token: token!,
                })
              : email.includes('@')
                ? await auth.signIn.email({ email, password })
                : await auth.signIn.username({ username: email, password });
      const text =
        result.error?.message ||
        (activeMode === 'signup'
          ? 'Check your email to verify your account.'
          : activeMode === 'forgot'
            ? 'If the account exists, a reset link has been sent.'
            : activeMode === 'reset'
              ? 'Password updated. Return to sign in.'
              : '');
      setMessage(text ? { text, error: Boolean(result.error) } : null);
    } catch {
      setMessage({ text: 'Unable to connect. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={className}>
      <h2 className="text-xl font-semibold">
        {activeMode === 'signup'
          ? 'Create an account'
          : activeMode === 'forgot'
            ? 'Recover your account'
            : activeMode === 'reset'
              ? 'Set a new password'
              : 'Welcome back'}
      </h2>
      <form
        className="mt-6 grid gap-4"
        onSubmit={submit}
        aria-describedby={message?.error ? 'account-form-message' : undefined}
      >
        {activeMode === 'signup' && (
          <label>
            Name
            <Input name="name" required autoComplete="name" />
          </label>
        )}
        {activeMode === 'signup' && (
          <label>
            Username
            <Input name="username" required autoComplete="username" />
          </label>
        )}
        {activeMode !== 'reset' && (
          <label>
            {activeMode === 'signin' ? 'Email or username' : 'Email'}
            <Input
              name="email"
              type={activeMode === 'signin' ? 'text' : 'email'}
              required
              autoComplete="email"
            />
          </label>
        )}
        {activeMode !== 'forgot' && (
          <label>
            Password
            <Input
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete={
                activeMode === 'signin' ? 'current-password' : 'new-password'
              }
            />
          </label>
        )}
        <Button disabled={busy} type="submit">
          {busy
            ? 'Please wait…'
            : activeMode === 'signin'
              ? 'Sign in'
              : activeMode === 'signup'
                ? 'Register'
                : activeMode === 'forgot'
                  ? 'Send reset link'
                  : 'Update password'}
        </Button>
      </form>
      {message && (
        <p
          id="account-form-message"
          ref={messageRef}
          tabIndex={-1}
          className="mt-4"
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {token ? (
          <a href={returnUrl ?? '/'}>Return to sign in</a>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
            >
              {mode === 'signup' ? 'Sign in instead' : 'Create account'}
            </Button>
            {mode === 'forgot' ? (
              <Button variant="ghost" onClick={() => setMode('signin')}>
                Back to sign in
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setMode('forgot')}>
                Forgot password?
              </Button>
            )}
          </>
        )}
      </div>
      {import.meta.env.VITE_GOOGLE_ENABLED === 'true' && (
        <Button
          className="mt-4"
          variant="outline"
          onClick={() =>
            auth.signIn.social({
              provider: 'google',
              callbackURL: destination,
            })
          }
        >
          Continue with Google
        </Button>
      )}
    </section>
  );
}
