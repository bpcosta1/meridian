import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Compass, Loader2, Moon, Sparkles, Sun } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { GlassBadge, GlassButton, GlassInput, GlassPanel } from "../glass/primitives";

export interface AuthScreenProps {
  inviteToken?: string;
  onSuccess?: () => void;
}

type AuthMode = "login" | "register";

function AmbientMapBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.22), transparent 44%), radial-gradient(circle at 82% 28%, rgba(167, 139, 250, 0.18), transparent 46%), radial-gradient(circle at 52% 82%, rgba(52, 211, 153, 0.14), transparent 50%), var(--canvas-bg)",
      }}
    >
      <svg
        aria-hidden="true"
        className="h-full w-full opacity-20"
        xmlns="http://www.w3.org/2000/svg"
        width="100%"
        height="100%"
      >
        <title>Decorative map background</title>
        <defs>
          <pattern id="meridian-grid" width="64" height="64" patternUnits="userSpaceOnUse">
            <path
              d="M 64 0 L 0 0 0 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.6"
              className="text-sky-400/35"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#meridian-grid)" />
        <path
          d="M -80 420 Q 240 260 560 390 T 1280 280 T 1800 410"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="6 6"
          className="text-sky-400/50"
        />
        <circle cx="560" cy="390" r="6" className="fill-sky-400/60" />
        <circle cx="1020" cy="320" r="5" className="fill-violet-400/60" />
      </svg>
    </div>
  );
}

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
    <div className="relative flex min-h-full w-full items-center justify-center overflow-y-auto px-4 py-8">
      <AmbientMapBackdrop />

      <div className="relative z-10 w-full max-w-md space-y-4">
        {inviteToken ? (
          <div className="glass-pill flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
            <span>Sign in or create an account to automatically join the shared trip.</span>
          </div>
        ) : null}

        <GlassPanel className="p-6 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-sky-400/15 text-[var(--glass-accent)] shadow-inner">
                <Compass className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight">
                  {meta?.instanceName || "Meridian"}
                </h1>
                <p className="text-xs text-[var(--glass-text-muted)]">
                  Self-hosted collaborative travel planner
                </p>
              </div>
            </div>

            <GlassButton
              size="sm"
              variant="ghost"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="h-9 w-9 rounded-full p-0"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </GlassButton>
          </div>

          {/* Segmented Toggle */}
          {registrationEnabled ? (
            <div className="glass-segment w-full">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-full py-1.5 text-xs font-medium transition ${
                  mode === "login"
                    ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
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
                className={`flex-1 rounded-full py-1.5 text-xs font-medium transition ${
                  mode === "register"
                    ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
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
              className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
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
    <div className="relative flex min-h-full w-full items-center justify-center px-4 py-8">
      <AmbientMapBackdrop />

      <GlassPanel className="relative z-10 w-full max-w-md p-7 text-center space-y-4">
        {status === "loading" ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-sky-400/15 text-[var(--glass-accent)]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Joining Trip...</h2>
              <p className="text-xs text-[var(--glass-text-muted)]">
                Verifying your invitation and setting up collaborator access.
              </p>
            </div>
          </>
        ) : null}

        {status === "success" && acceptedResult ? (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-semibold">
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
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Invitation Unavailable</h2>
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
