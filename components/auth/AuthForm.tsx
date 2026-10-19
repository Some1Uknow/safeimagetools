import { useCallback, useEffect, useState, type SubmitEvent, type ReactNode } from "react";
import { authClient } from "../../lib/auth-client";
import { clearBillingState } from "../../lib/billing-state";
import BillingSummary from "./BillingSummary";
import PremiumBenefits from "../PremiumBenefits";
import { BrandWordmark } from "../BrandWordmark";
import { AccountIcon } from "../icons/AccountIcon";
import { AccountDashboard, type AccountSection } from "./AccountDashboard";

type AuthMode = "sign-in" | "sign-up" | "forgot-password" | "reset-password" | "account";

interface AuthFormProps {
  mode: AuthMode;
}

interface AuthCapabilities {
  google: boolean;
  emailPassword: boolean;
}

const returnPaths = new Set([
  "/background-remover",
  "/blur-background",
  "/account",
  "/billing/success",
  "/pricing",
  "/batch-compress",
  "/batch-convert",
  "/batch-resize",
]);

function callbackErrorMessage(code: string | null): string {
  if (code === "access_denied" || code === "user_cancelled" || code === "provider_error") {
    return "Google sign-in didn’t finish. Click Continue with Google to try again.";
  }
  if (code === "ACCOUNT_LINKING_MISMATCH" || code === "account_linking_mismatch") {
    return "That Google account is connected to another profile. Sign in to that profile or use account recovery.";
  }
  if (code) return "Sign-in could not be completed. Try again.";
  return "";
}

function safeReturnPath(): string {
  if (typeof window === "undefined") return "/account";
  const requested = new URL(window.location.href).searchParams.get("returnTo");
  if (!requested || requested.startsWith("//") || requested.includes("\\") || /%(?:2f|5c|25)/i.test(requested)) {
    return "/account";
  }
  try {
    const target = new URL(requested, window.location.origin);
    if (target.origin !== window.location.origin || target.pathname !== requested || target.hash) return "/account";
    if (target.pathname === "/billing/success") {
      const attemptIds = target.searchParams.getAll("attemptId");
      if (attemptIds.length === 1 && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptIds[0]) && [...target.searchParams.keys()].every((key) => key === "attemptId")) {
        return `/billing/success?attemptId=${encodeURIComponent(attemptIds[0])}`;
      }
      return "/account";
    }
    if (target.search) return "/account";
    return returnPaths.has(target.pathname) ? target.pathname : "/account";
  } catch {
    return "/account";
  }
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    const code = (error as { code?: string }).code;
    if (code === "INVALID_EMAIL_OR_PASSWORD") return "The email or password doesn’t match. Try again.";
    if (code === "EMAIL_NOT_VERIFIED") return "Check your inbox and verify your email before signing in.";
    if (code === "USER_ALREADY_EXISTS") return "This email already has an account. Sign in instead.";
    if (code === "PASSWORD_TOO_SHORT") return "Choose a longer password.";
  }
  return "We couldn’t finish this step. Try again.";
}

function AuthShell({ children, title, intro }: { children: ReactNode; title: string; intro: string }) {
  const content = <div className="mx-auto w-full max-w-md">
    <a href="/" className="inline-flex min-h-11 items-center"><BrandWordmark className="w-40" alt="SafeImageTools home" /></a>
    <h1 className="mt-10 text-3xl font-semibold tracking-tight text-[#172554] sm:text-4xl">{title}</h1>
    <p className="mt-3 text-base leading-7 text-[#5b6472]">{intro}</p>
    {children}
  </div>;
  if (title === "Your account") return <section className="mx-auto max-w-md rounded-2xl border border-[#e3e5df] bg-white p-6 sm:p-9">{content}</section>;
  return <section className="grid bg-white lg:grid-cols-2"><div className="flex min-h-[65vh] items-center px-6 py-12 sm:px-12 lg:min-h-screen lg:py-16">{content}</div><PremiumBenefits login /></section>;
}

function GoogleSignInButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return <button type="button" onClick={onClick} disabled={busy} className="mt-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#cfd4cc] px-4 font-semibold text-[#293128] transition hover:bg-[#f6f7f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:opacity-60"><img src="/brand/google.svg" width="20" height="20" alt="" aria-hidden="true" className="h-5 w-5 shrink-0" />Continue with Google</button>;
}

function Message({ text, error = false }: { text: string; error?: boolean }) {
  if (!text) return null;
  return (
    <p className={`mt-4 rounded-xl px-3 py-2 text-sm ${error ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`} role={error ? "alert" : "status"}>
      {text}
    </p>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  required = true,
  minLength,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
}) {
  return (
    <label className="mt-4 block text-sm font-medium text-[#353b34]" htmlFor={name}>
      {label}
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        className="mt-1.5 block min-h-12 w-full rounded-xl border border-[#cfd4cc] bg-white px-3 text-base text-[#1e211e] outline-none transition focus:border-[#557c52] focus:ring-2 focus:ring-[#557c52]/20"
      />
    </label>
  );
}

function SubmitButton({ children, busy }: { children: ReactNode; busy: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#3f633d] px-4 font-semibold text-white transition hover:bg-[#345331] focus:outline-none focus:ring-2 focus:ring-[#557c52] focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
    >
      {busy ? "Please wait…" : children}
    </button>
  );
}

export default function AuthForm({ mode }: AuthFormProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [accountSection, setAccountSection] = useState<AccountSection>("profile");
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState(false);
  const [accounts, setAccounts] = useState<Array<{ id: string; providerId: string }>>([]);
  const [capabilities, setCapabilities] = useState<AuthCapabilities | null>(null);
  const sessionState = authClient.useSession();
  const user = sessionState.data?.user;

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/capabilities", { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (!active) return;
        setCapabilities({
          google: result?.google === true,
          emailPassword: result?.emailPassword === true,
        });
      })
      .catch(() => {
        if (active) setCapabilities({ google: false, emailPassword: false });
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const error = callbackErrorMessage(new URL(window.location.href).searchParams.get("error"));
    if (error) {
      setMessage(error);
      setHasError(true);
    }
  }, []);

  const loadAccountMethods = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(false);
    try {
      const result = await authClient.listAccounts();
      if (result.error) throw result.error;
      setAccounts(result.data ?? []);
    } catch { setAccountsError(true); }
    finally { setAccountsLoading(false); }
  }, []);

  useEffect(() => {
    if (mode !== "account") return;
    const syncSection = () => {
      const hash = window.location.hash.slice(1);
      setAccountSection(hash === "premium" || hash === "security" ? hash : new URL(window.location.href).searchParams.has("checkoutAttempt") && !hash ? "premium" : "profile");
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, [mode]);

  useEffect(() => {
    if (mode !== "account" || sessionState.isPending || sessionState.error) return;
    if (!user) {
      const current = new URL(window.location.href);
      const redirect = new URLSearchParams({ returnTo: "/account" });
      const error = current.searchParams.get("error");
      if (error) redirect.set("error", error);
      window.location.replace(`/sign-in?${redirect.toString()}`);
      return;
    }
    void loadAccountMethods();
  }, [mode, sessionState.isPending, sessionState.error, user?.id, loadAccountMethods]);

  const run = async (action: () => Promise<unknown>, successText: string) => {
    setBusy(true);
    setMessage("");
    setHasError(false);
    try {
      const result = await action();
      if (result && typeof result === "object" && "error" in result && result.error) {
        throw result.error;
      }
      setMessage(successText);
    } catch (error) {
      setHasError(true);
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const name = String(data.get("name") ?? "").trim();
    const returnTo = safeReturnPath();

    if (mode === "sign-up") {
      await run(async () => authClient.signUp.email({ name, email, password, callbackURL: returnTo }), "Check your inbox for the verification link. You can sign in after verifying your email.");
      return;
    }
    if (mode === "sign-in") {
      await run(async () => {
        const result = await authClient.signIn.email({ email, password, callbackURL: returnTo });
        if (!result.error) window.location.assign(returnTo);
        return result;
      }, "Signed in.");
      return;
    }
    if (mode === "forgot-password") {
      await run(async () => authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }), "If this email exists in our system, check your inbox for a reset link.");
      return;
    }
    if (mode === "reset-password") {
      const token = new URL(window.location.href).searchParams.get("token") ?? "";
      await run(async () => authClient.resetPassword({ newPassword, token }), "Your password has been reset. You can now sign in.");
      return;
    }
    if (mode === "account") {
      if (data.has("newEmail")) {
        const newEmail = String(data.get("newEmail") ?? "").trim();
        await run(async () => authClient.changeEmail({ newEmail, callbackURL: "/account" }), "Check the new email address to confirm the change.");
        return;
      }
      if (accounts.some((account) => account.providerId === "credential")) {
        await run(async () => authClient.changePassword({ currentPassword: password, newPassword, revokeOtherSessions: true }), "Your password has been changed.");
      } else {
        await run(async () => {
          const response = await fetch("/api/account/set-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ newPassword }),
          });
          const result = await response.json();
          if (!response.ok) throw result.error ?? new Error("The password could not be updated.");
          return result;
        }, "A password has been added to your account.");
      }
    }
  };

  const googleSignIn = async () => {
    await run(async () => {
      const result = await authClient.signIn.social({ provider: "google", callbackURL: safeReturnPath(), errorCallbackURL: "/account" });
      if (result.data?.url) window.location.assign(result.data.url);
      return result;
    }, "Opening Google sign-in…");
  };

  const linkGoogle = async () => {
    await run(async () => {
      const result = await authClient.linkSocial({ provider: "google", callbackURL: "/account", errorCallbackURL: "/account" });
      if (result.data?.url) window.location.assign(result.data.url);
      return result;
    }, "Opening Google to link your account…");
  };

  const signOut = async () => {
    await run(async () => {
      const result = await authClient.signOut();
      if (!result.error) { clearBillingState(); window.location.assign("/sign-in"); }
      return result;
    }, "Signed out.");
  };

  if (mode === "account") {
    if (sessionState.error) return <section className="mx-auto max-w-lg px-5 py-16"><h1 className="text-3xl font-semibold text-[#172554]">Your account</h1><p role="alert" className="mt-4 text-sm text-[#5b6472]">Your account could not be loaded.</p><button type="button" onClick={() => void sessionState.refetch()} className="mt-5 min-h-11 rounded-lg border border-[#dbe3f0] px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-[#4264d8]">Try again</button></section>;
    if (sessionState.isPending || !user) return <section className="mx-auto max-w-7xl px-5 py-12"><h1 className="text-3xl font-semibold text-[#172554]">Your account</h1><p className="mt-4 text-sm text-[#5b6472]" role="status">Loading your account…</p></section>;
    const hasPassword = accounts.some(account => account.providerId === "credential");
    return <AccountDashboard name={user.name || "Your account"} section={accountSection} onSectionChange={setAccountSection} onSignOut={() => void signOut()} busy={busy}>
      <section id="profile" hidden={accountSection !== "profile"} aria-labelledby="account-profile-title">
        <h2 id="account-profile-title" className="flex items-center gap-3 text-xl font-semibold text-[#172554]"><AccountIcon kind="user" />Profile</h2>
        <dl className="mt-6 divide-y divide-[#e7edf5]" data-clarity-mask="true">
          <div className="py-4 first:pt-0"><dt className="text-sm text-[#5b6472]">Name</dt><dd className="mt-2 break-words font-medium text-[#172554]">{user.name || "Not provided"}</dd></div>
          <div className="py-4"><dt className="flex items-center gap-2 text-sm text-[#5b6472]"><AccountIcon kind="mail" className="h-4 w-4 shrink-0" />Email address</dt><dd className="mt-2 break-all font-medium text-[#172554]">{user.email}</dd><dd className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#5b6472]">{user.emailVerified && <AccountIcon kind="check" className="h-4 w-4 shrink-0" />}{user.emailVerified ? "Email verified" : "Email not verified"}</dd></div>
        </dl>
      </section>
      <div id="premium" hidden={accountSection !== "premium"} className="account-billing-panel"><BillingSummary dashboard /></div>
      <section id="security" hidden={accountSection !== "security"} aria-labelledby="account-security-title">
        <h2 id="account-security-title" className="flex items-center gap-3 text-xl font-semibold text-[#172554]"><AccountIcon kind="security" />Sign-in options</h2>
        {accountsLoading ? <p role="status" className="mt-5 text-sm text-[#5b6472]">Loading sign-in details…</p> : accountsError ? <div className="mt-5"><p role="alert" className="text-sm text-[#9c3428]">Your sign-in details could not be loaded.</p><button type="button" onClick={() => void loadAccountMethods()} className="mt-3 min-h-11 rounded-lg border border-[#dbe3f0] px-4 text-sm">Try again</button></div> : <>
          <ul className="mt-5 divide-y divide-[#e7edf5]">{accounts.map(account => <li key={account.id} className="flex items-center justify-between gap-3 py-4"><span className="flex items-center gap-3 text-sm font-medium text-[#172554]">{account.providerId === "google" ? <img src="/brand/google.svg" width="20" height="20" alt="" /> : <AccountIcon kind="security" />}{account.providerId === "google" ? "Google" : account.providerId === "credential" ? "Email and password" : account.providerId}</span><span className="flex items-center gap-1.5 text-xs text-[#5b6472]"><AccountIcon kind="check" className="h-4 w-4 shrink-0" />Connected</span></li>)}</ul>
          {capabilities?.google && !accounts.some(account => account.providerId === "google") && <button type="button" onClick={linkGoogle} disabled={busy} className="mt-4 inline-flex min-h-11 items-center gap-3 rounded-xl border border-[#dbe3f0] px-4 text-sm font-medium hover:bg-[#eff6ff] focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:opacity-60"><img src="/brand/google.svg" width="20" height="20" alt="" />Link Google account</button>}
          {capabilities?.emailPassword && <>
            <form onSubmit={submit} className="mt-7 border-t border-[#e7edf5] pt-6">
              <h3 className="flex items-center gap-2 text-base font-semibold"><AccountIcon kind="mail" />Change email</h3>
              <Field label="New email address" name="newEmail" type="email" autoComplete="email" />
              <button type="submit" disabled={busy} className="mt-4 min-h-11 rounded-xl border border-[#dbe3f0] px-4 text-sm font-medium hover:bg-[#eff6ff] focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:opacity-60">Send confirmation</button>
            </form>
            <form onSubmit={submit} className="mt-7 border-t border-[#e7edf5] pt-6">
              <h3 className="flex items-center gap-2 text-base font-semibold"><AccountIcon kind="security" />{hasPassword ? "Change password" : "Add a password"}</h3>
              {hasPassword && <Field label="Current password" name="password" type="password" autoComplete="current-password" />}
              <Field label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} />
              <button type="submit" disabled={busy || !user.emailVerified} className="mt-4 min-h-11 rounded-xl border border-[#dbe3f0] px-4 text-sm font-medium hover:bg-[#eff6ff] focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:opacity-60">Save password</button>
              {!user.emailVerified && <p className="mt-2 text-xs text-[#5b6472]">Verify your email before setting a password.</p>}
            </form>
          </>}
        </>}
      </section>
      <Message text={message} error={hasError} />
    </AccountDashboard>;
  }

  if (mode === "forgot-password") {
    if (!capabilities?.emailPassword) return <SignInOnly capabilities={capabilities} busy={busy} onGoogleSignIn={googleSignIn} message={message} error={hasError} />;
    return (
      <AuthShell title="Reset your password" intro="Enter the email address on your account. We’ll send a reset link if it matches an account.">
        <form onSubmit={submit}>
          <Field label="Email address" name="email" type="email" autoComplete="email" />
          <SubmitButton busy={busy}>Send reset link</SubmitButton>
        </form>
        <Message text={message} error={hasError} />
        <p className="mt-5 text-sm text-[#626960]"><a className="underline" href="/sign-in">Back to sign in</a></p>
      </AuthShell>
    );
  }

  if (mode === "reset-password") {
    if (!capabilities?.emailPassword) return <SignInOnly capabilities={capabilities} busy={busy} onGoogleSignIn={googleSignIn} message={message} error={hasError} />;
    const hasToken = typeof window !== "undefined" && new URL(window.location.href).searchParams.has("token");
    return (
      <AuthShell title="Choose a new password" intro="Use at least 12 characters. Your other signed-in sessions will be revoked.">
        {hasToken ? (
          <form onSubmit={submit}>
            <Field label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} />
            <SubmitButton busy={busy}>Reset password</SubmitButton>
          </form>
        ) : <p className="mt-5 text-sm text-[#626960]">Open the reset link from your email, or <a className="underline" href="/forgot-password">request another one</a>.</p>}
        <Message text={message} error={hasError} />
        <p className="mt-5 text-sm text-[#626960]"><a className="underline" href="/sign-in">Back to sign in</a></p>
      </AuthShell>
    );
  }

  const signingUp = mode === "sign-up";
  if (signingUp && !capabilities?.emailPassword) return <SignInOnly capabilities={capabilities} busy={busy} onGoogleSignIn={googleSignIn} message={message} error={hasError} />;
  return (
    <AuthShell
      title={signingUp ? "Create your account" : "Sign in"}
      intro={signingUp ? "Verify your email to finish creating your account." : "Sign in to manage your account and Premium access."}
    >
      {capabilities === null && <p className="mt-6 text-sm text-[#626960]" role="status">Checking sign-in options…</p>}
      {capabilities?.google && !signingUp && (
        <GoogleSignInButton onClick={googleSignIn} busy={busy} />
      )}
      {capabilities?.emailPassword && <form onSubmit={submit} className="mt-6">
        {signingUp && <Field label="Name" name="name" autoComplete="name" />}
        <Field label="Email address" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete={signingUp ? "new-password" : "current-password"} minLength={signingUp ? 12 : undefined} />
        {!signingUp && <p className="mt-2 text-right text-sm"><a className="text-[#3154c8] underline" href="/forgot-password">Forgot password?</a></p>}
        <SubmitButton busy={busy}>{signingUp ? "Create account" : "Sign in"}</SubmitButton>
      </form>}
      <Message text={message} error={hasError} />
      {capabilities?.emailPassword && <p className="mt-5 text-sm text-[#626960]">
        {signingUp ? <>Already have an account? <a className="font-medium text-[#3154c8] underline" href="/sign-in">Sign in</a></> : <>New here? <a className="font-medium text-[#3154c8] underline" href="/sign-up">Create an account</a></>}
      </p>}
      {capabilities && !capabilities.google && !capabilities.emailPassword && <p className="mt-6 text-sm text-[#626960]" role="status">Sign-in is currently unavailable.</p>}
    </AuthShell>
  );
}

function SignInOnly({
  capabilities,
  busy,
  onGoogleSignIn,
  message,
  error,
}: {
  capabilities: AuthCapabilities | null;
  busy: boolean;
  onGoogleSignIn: () => void;
  message: string;
  error: boolean;
}) {
  return (
    <AuthShell title="Sign in with Google" intro={capabilities === null ? "Checking available sign-in options." : "Use your Google account to continue."}>
      {capabilities === null && <p className="mt-6 text-sm text-[#626960]" role="status">Checking sign-in options…</p>}
      {capabilities?.google && <GoogleSignInButton onClick={onGoogleSignIn} busy={busy} />}
      {capabilities && !capabilities.google && <p className="mt-6 text-sm text-[#626960]" role="status">Sign-in is currently unavailable.</p>}
      <Message text={message} error={error} />
      <p className="mt-5 text-sm text-[#626960]"><a className="underline" href="/sign-in">Back to sign in</a></p>
    </AuthShell>
  );
}
