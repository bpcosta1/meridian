import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Compass, Loader2, Moon, Sparkles, Sun } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { AUTH_HERO_IMAGE_URL } from "../../lib/covers";
import { useTheme } from "../../lib/theme";
import { GlassBadge, GlassButton, GlassInput, GlassPanel } from "../glass/primitives";

export interface AuthScreenProps {
  inviteToken?: string;
  onSuccess?: () => void;
}

type AuthMode = "login" | "register";

export function AuthScreen({ inviteToken, onSuccess }: AuthScreenProps) {
  const { login, register, meta } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const registrationEnabled = meta?.features.registrationEnabled ?? true;
  const [mode, setMode] = useState<AuthMode>("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [homeCurrency, setHomeCurrency] = useState("USD");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!registrationEnabled && mode === "register") {
      setMode("login");
    }
  }, [registrationEnabled, mode]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg("Email address is required");
      return;
    }

    if (mode === "register") {
      const trimmedName = name.trim();
      if (!trimmedName) {
        setErrorMsg("Your name is required");
        return;
      }
      if (password.length < 8) {
        setErrorMsg("Password must be at least 8 characters");
        return;
      }
      const currency = homeCurrency.trim().toUpperCase() || "USD";
      if (currency.length !== 3) {
        setErrorMsg("Home currency must be a 3-letter code (e.g. USD)");
        return;
      }

      setSubmitting(true);
      try {
        await register({
          email: trimmedEmail,
          name: trimmedName,
          password,
          homeCurrency: currency,
        });
        onSuccess?.();
      } catch (err) {
        setErrorMsg(extractApiError(err, "Registration failed"));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg("Password is required");
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
      onSuccess?.();
    } catch (err) {
      setErrorMsg(extractApiError(err, "Invalid email or password"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)]">
      {/* Editorial Photo Hero */}
      <div className="relative h-64 w-full overflow-hidden sm:h-72">
        <img
          src={AUTH_HERO_IMAGE_URL}
          alt="Alpine mountain pass at golden hour"
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/35 to-slate-950/75"
        />

        {/* Top Floating Liquid Glass Brand & Theme Controls */}
        <div className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-4 pt-5 sm:px-6">
          <div className="liquid-chrome-hero flex items-center gap-2.5 px-3.5 py-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white">
              <Compass className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-wide text-white">
              {meta?.instanceName || "Meridian"}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="liquid-chrome-hero flex h-9 w-9 items-center justify-center p-0"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        {/* Hero Headline */}
        <div className="relative z-10 mx-auto max-w-md px-4 pt-6 text-center sm:pt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80">
            Collaborative Travel Studio
          </p>
          <h1 className="editorial-serif mt-1.5 text-3xl font-medium tracking-tight text-white sm:text-4xl">
            Every journey has a story
          </h1>
        </div>
      </div>

      {/* Solid Rounded Editorial Auth Sheet */}
      <div className="relative z-20 mx-auto -mt-8 w-full max-w-md px-4 pb-12">
        {inviteToken ? (
          <div className="mb-3 flex items-center justify-center gap-2 rounded-full border border-[var(--glass-accent-border)] bg-[var(--card-bg)] px-4 py-2 text-center text-xs font-medium shadow-sm">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
            <span>Sign in or create an account to automatically join the shared trip.</span>
          </div>
        ) : null}

        <GlassPanel className="space-y-5 p-6 sm:p-7">
          <div className="space-y-1 text-center">
            <h2 className="editorial-serif text-xl font-medium tracking-tight">
              {mode === "register" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="text-xs text-[var(--glass-text-muted)]">
              Self-hosted itineraries, encrypted bookings, and shared budgets
            </p>
          </div>

          {registrationEnabled ? (
            <div className="glass-segment w-full">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition ${
                  mode === "register"
                    ? "bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                Create Account
              </button>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[var(--glass-danger-border)] bg-[var(--glass-danger-bg)] px-3 py-2.5 text-xs text-[var(--glass-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && registrationEnabled ? (
              <div>
                <label htmlFor="auth-name" className="mb-1 block text-xs font-medium">
                  Name
                </label>
                <GlassInput
                  id="auth-name"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium">
                Email
              </label>
              <GlassInput
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="alex@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-medium">
                Password
              </label>
              <GlassInput
                id="auth-password"
                type="password"
                required
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                placeholder={mode === "register" ? "At least 8 characters" : "Enter password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {mode === "register" && registrationEnabled ? (
              <div>
                <label htmlFor="auth-currency" className="mb-1 block text-xs font-medium">
                  Home Currency
                </label>
                <GlassInput
                  id="auth-currency"
                  type="text"
                  maxLength={3}
                  placeholder="USD"
                  value={homeCurrency}
                  onChange={(e) => setHomeCurrency(e.target.value.toUpperCase())}
                />
              </div>
            ) : null}

            <GlassButton
              type="submit"
              variant="primary"
              size="lg"
              disabled={submitting}
              className="mt-2 w-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === "register" ? "Creating Account..." : "Signing In..."}
                </>
              ) : mode === "register" ? (
                "Create Account"
              ) : (
                "Sign In"
              )}
            </GlassButton>
          </form>

          {!registrationEnabled ? (
            <p className="text-center text-[11px] text-[var(--glass-text-subtle)]">
              Public registration is disabled on this instance.
            </p>
          ) : null}
        </GlassPanel>
      </div>
    </div>
  );
}

export interface InviteAcceptViewProps {
  token: string;
  onAccepted: (tripId: string) => void;
  onCancel: () => void;
}

export function InviteAcceptView({ token, onAccepted, onCancel }: InviteAcceptViewProps) {
  const queryClient = useQueryClient();
  const startedRef = useRef(false);

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [acceptedResult, setAcceptedResult] = useState<{
    tripId: string;
    role: string;
    alreadyMember: boolean;
  } | null>(null);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    let active = true;
    (async () => {
      const { data, error } = await api.POST("/api/v1/invites/{token}/accept", {
        params: { path: { token } },
      });
      if (!active) return;
      if (error || !data) {
        setStatus("error");
        setErrorMsg(extractApiError(error, "This invitation link is invalid or has expired."));
        return;
      }

      setAcceptedResult(data);
      setStatus("success");
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      queryClient.invalidateQueries({ queryKey: ["trip", data.tripId] });
      onAccepted(data.tripId);
    })();

    return () => {
      active = false;
    };
  }, [token, onAccepted, queryClient]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] px-4 py-8">
      <GlassPanel className="w-full max-w-md space-y-4 p-7 text-center">
        {status === "loading" ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--glass-accent-border)] bg-[var(--glass-accent-bg)] text-[var(--glass-accent)]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="editorial-serif text-lg font-medium">Joining Trip...</h2>
              <p className="text-xs text-[var(--glass-text-muted)]">
                Verifying your invitation and setting up collaborator access.
              </p>
            </div>
          </>
        ) : null}

        {status === "success" && acceptedResult ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--glass-success-border)] bg-[var(--glass-success-bg)] text-[var(--glass-success)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h2 className="editorial-serif text-lg font-medium">
                {acceptedResult.alreadyMember ? "Already a Collaborator" : "Invitation Accepted"}
              </h2>
              <div className="flex justify-center">
                <GlassBadge tone="success">Role: {acceptedResult.role}</GlassBadge>
              </div>
              <p className="text-xs text-[var(--glass-text-muted)]">
                Opening the trip workspace now...
              </p>
            </div>
            <div className="pt-2">
              <GlassButton
                variant="primary"
                onClick={() => onAccepted(acceptedResult.tripId)}
                className="w-full"
              >
                Open Trip
              </GlassButton>
            </div>
          </>
        ) : null}

        {status === "error" ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--glass-danger-border)] bg-[var(--glass-danger-bg)] text-[var(--glass-danger)]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="editorial-serif text-lg font-medium">Invitation Unavailable</h2>
              <p className="text-xs text-[var(--glass-text-muted)]">
                {errorMsg ?? "This invite link could not be accepted."}
              </p>
            </div>
            <div className="pt-2">
              <GlassButton onClick={onCancel} className="w-full">
                Back to Trips
              </GlassButton>
            </div>
          </>
        ) : null}
      </GlassPanel>
    </div>
  );
}
