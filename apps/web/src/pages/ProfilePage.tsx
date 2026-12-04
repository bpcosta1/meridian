import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Key,
  LogOut,
  Moon,
  Plus,
  Settings,
  Shield,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { GlassBadge, GlassButton, GlassInput, GlassPanel } from "../components/glass/primitives";
import { useToast } from "../components/glass/Toast";
import { api, extractApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { formatDateShort } from "../lib/types";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "TR";
}

export function ProfilePage() {
  const queryClient = useQueryClient();
  const { user, meta, logout, refreshUser, refreshMeta } = useAuth();
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();

  const isAdmin = user?.instanceRole === "admin";

  // Profile state
  const [name, setName] = useState(user?.name ?? "");
  const [homeCurrency, setHomeCurrency] = useState(user?.homeCurrency ?? "USD");

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // API keys state
  const [newKeyName, setNewKeyName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Admin settings state
  const [instanceName, setInstanceName] = useState("");
  const [registrationEnabled, setRegistrationEnabled] = useState(true);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setHomeCurrency(user.homeCurrency);
    }
  }, [user]);

  const apiKeysQuery = useQuery({
    queryKey: ["auth", "api-keys"],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/auth/api-keys");
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load API keys"));
      }
      return data.apiKeys;
    },
  });

  const adminSettingsQuery = useQuery({
    queryKey: ["admin", "settings"],
    enabled: Boolean(user && isAdmin),
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/admin/settings");
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load instance settings"));
      }
      return data;
    },
  });

  useEffect(() => {
    if (adminSettingsQuery.data) {
      setInstanceName(adminSettingsQuery.data.instanceName);
      setRegistrationEnabled(adminSettingsQuery.data.registrationEnabled);
    }
  }, [adminSettingsQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("Name is required");
      const cur = homeCurrency.trim().toUpperCase();
      if (cur.length !== 3) throw new Error("Home currency must be a 3-letter code");

      const { data, error } = await api.PATCH("/api/v1/auth/me", {
        body: {
          name: trimmedName,
          homeCurrency: cur,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to update profile"));
      }
      return data;
    },
    onSuccess: async () => {
      await refreshUser();
      pushToast("Profile updated", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update profile"), "error");
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword) throw new Error("Enter your current password");
      if (newPassword.length < 8) {
        throw new Error("New password must be at least 8 characters");
      }
      if (newPassword !== confirmPassword) {
        throw new Error("New passwords do not match");
      }

      const { error } = await api.POST("/api/v1/auth/change-password", {
        body: {
          currentPassword,
          newPassword,
        },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to change password"));
      }
    },
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      pushToast("Password updated", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not change password"), "error");
    },
  });

  const createApiKeyMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newKeyName.trim();
      if (!trimmed) throw new Error("Key name is required");
      let days: number | undefined;
      if (expiresInDays.trim() !== "") {
        const parsed = Number.parseInt(expiresInDays.trim(), 10);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 3650) {
          throw new Error("Expiration must be between 1 and 3650 days");
        }
        days = parsed;
      }

      const { data, error } = await api.POST("/api/v1/auth/api-keys", {
        body: {
          name: trimmed,
          ...(days !== undefined ? { expiresInDays: days } : {}),
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to create API key"));
      }
      return data;
    },
    onSuccess: (data) => {
      setRevealedToken(data.token);
      setNewKeyName("");
      setExpiresInDays("");
      void queryClient.invalidateQueries({ queryKey: ["auth", "api-keys"] });
      pushToast("API key created", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not create API key"), "error");
    },
  });

  const revokeApiKeyMutation = useMutation({
    mutationFn: async (keyId: string) => {
      const { error } = await api.DELETE("/api/v1/auth/api-keys/{keyId}", {
        params: { path: { keyId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to revoke API key"));
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["auth", "api-keys"] });
      pushToast("API key revoked", "info");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not revoke API key"), "error");
    },
  });

  const updateAdminSettingsMutation = useMutation({
    mutationFn: async () => {
      const trimmed = instanceName.trim();
      if (!trimmed) throw new Error("Instance name is required");
      const { data, error } = await api.PATCH("/api/v1/admin/settings", {
        body: {
          instanceName: trimmed,
          registrationEnabled,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to save instance settings"));
      }
      return data;
    },
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
      await refreshMeta();
      pushToast("Instance settings saved", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update instance settings"), "error");
    },
  });

  async function handleCopyToken() {
    if (!revealedToken) return;
    try {
      await navigator.clipboard.writeText(revealedToken);
      setCopiedToken(true);
      pushToast("API key copied", "success");
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      pushToast("Could not copy to clipboard", "error");
    }
  }

  function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    updateProfileMutation.mutate();
  }

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    changePasswordMutation.mutate();
  }

  function handleCreateKeySubmit(e: FormEvent) {
    e.preventDefault();
    createApiKeyMutation.mutate();
  }

  function handleAdminSubmit(e: FormEvent) {
    e.preventDefault();
    updateAdminSettingsMutation.mutate();
  }

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] px-4 pt-8 pb-32 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Profile Header */}
        <header className="glass-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--ink-primary)] text-base font-semibold text-[var(--ink-fg)]">
              {user ? getInitials(user.name) : "TR"}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="editorial-serif truncate text-2xl font-medium tracking-tight">
                  {user?.name ?? "Traveler"}
                </h1>
                <GlassBadge tone={isAdmin ? "accent" : "neutral"}>
                  {user?.instanceRole ?? "user"}
                </GlassBadge>
              </div>
              <p className="truncate text-xs text-[var(--glass-text-muted)]">{user?.email}</p>
              {meta?.instanceName ? (
                <p className="mt-0.5 text-[11px] text-[var(--glass-text-subtle)]">
                  Instance: {meta.instanceName}
                </p>
              ) : null}
            </div>
          </div>

          <GlassButton variant="danger" size="sm" onClick={() => void logout()}>
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </GlassButton>
        </header>

        {/* Appearance & Profile Details */}
        <section className="glass-surface space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[var(--glass-accent)]" />
            <h2 className="editorial-serif text-lg font-medium">Profile & Appearance</h2>
          </div>

          {/* Theme Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] px-4 py-3">
            <div>
              <p className="text-xs font-semibold">Theme</p>
              <p className="text-[11px] text-[var(--glass-text-muted)]">
                Switch between Alabaster editorial light and Obsidian dark
              </p>
            </div>
            <div className="glass-segment">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  theme === "light"
                    ? "bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  theme === "dark"
                    ? "bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                    : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="mb-1 block text-xs font-medium">
                  Display Name
                </label>
                <GlassInput
                  id="profile-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="profile-currency" className="mb-1 block text-xs font-medium">
                  Home Currency
                </label>
                <GlassInput
                  id="profile-currency"
                  required
                  maxLength={3}
                  value={homeCurrency}
                  onChange={(e) => setHomeCurrency(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <GlassButton
                type="submit"
                variant="primary"
                disabled={updateProfileMutation.isPending}
              >
                {updateProfileMutation.isPending ? "Saving..." : "Save Profile"}
              </GlassButton>
            </div>
          </form>
        </section>

        {/* Security / Change Password */}
        <section className="glass-surface space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--glass-accent)]" />
            <h2 className="editorial-serif text-lg font-medium">Security</h2>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="sec-current-pw" className="mb-1 block text-xs font-medium">
                Current Password
              </label>
              <GlassInput
                id="sec-current-pw"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sec-new-pw" className="mb-1 block text-xs font-medium">
                  New Password
                </label>
                <GlassInput
                  id="sec-new-pw"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="sec-confirm-pw" className="mb-1 block text-xs font-medium">
                  Confirm New Password
                </label>
                <GlassInput
                  id="sec-confirm-pw"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <GlassButton
                type="submit"
                variant="primary"
                disabled={changePasswordMutation.isPending}
              >
                {changePasswordMutation.isPending ? "Updating..." : "Change Password"}
              </GlassButton>
            </div>
          </form>
        </section>

        {/* Personal API Keys */}
        <section className="glass-surface space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Key className="h-4 w-4 text-[var(--glass-accent)]" />
            <h2 className="editorial-serif text-lg font-medium">Personal API Keys</h2>
          </div>

          {revealedToken ? (
            <div className="space-y-2 rounded-2xl border border-[var(--glass-success-border)] bg-[var(--glass-success-bg)] p-3.5">
              <p className="text-xs font-semibold text-[var(--glass-success)]">
                New API Key Created (copy now, shown once)
              </p>
              <div className="flex items-center gap-2">
                <GlassInput
                  readOnly
                  aria-label="Generated API key secret"
                  value={revealedToken}
                  className="font-mono text-xs"
                />
                <GlassButton size="sm" onClick={handleCopyToken} aria-label="Copy API key">
                  {copiedToken ? (
                    <Check className="h-3.5 w-3.5 text-[var(--glass-success)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </GlassButton>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleCreateKeySubmit} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[180px] flex-1">
              <label htmlFor="apikey-name" className="mb-1 block text-xs font-medium">
                Key Name
              </label>
              <GlassInput
                id="apikey-name"
                placeholder="e.g. CLI Automation"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="py-1.5 text-xs"
              />
            </div>
            <div className="w-28">
              <label htmlFor="apikey-days" className="mb-1 block text-xs font-medium">
                Expires (days)
              </label>
              <GlassInput
                id="apikey-days"
                type="number"
                min={1}
                max={3650}
                placeholder="Never"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                className="py-1.5 text-xs"
              />
            </div>
            <GlassButton
              type="submit"
              size="sm"
              variant="primary"
              disabled={createApiKeyMutation.isPending || !newKeyName.trim()}
            >
              <Plus className="h-3.5 w-3.5" />
              {createApiKeyMutation.isPending ? "Creating..." : "Create Key"}
            </GlassButton>
          </form>

          {apiKeysQuery.isLoading ? (
            <p className="text-xs text-[var(--glass-text-muted)]">Loading API keys...</p>
          ) : apiKeysQuery.isError ? (
            <p className="text-xs text-[var(--glass-danger)]">
              {extractApiError(apiKeysQuery.error, "Could not load API keys")}
            </p>
          ) : (apiKeysQuery.data?.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] p-4 text-center text-xs text-[var(--glass-text-muted)]">
              No personal API keys created yet.
            </div>
          ) : (
            <div className="space-y-2">
              {apiKeysQuery.data?.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-semibold">{k.name}</span>
                      <code className="rounded bg-[var(--card-bg)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--glass-text-muted)]">
                        {k.keyPrefix}...
                      </code>
                    </div>
                    <p className="text-[11px] text-[var(--glass-text-subtle)]">
                      Created {formatDateShort(k.createdAt)}
                      {k.lastUsedAt
                        ? ` - Last used ${formatDateShort(k.lastUsedAt)}`
                        : " - Never used"}
                      {k.expiresAt ? ` - Expires ${formatDateShort(k.expiresAt)}` : ""}
                    </p>
                  </div>

                  <GlassButton
                    size="sm"
                    variant="ghost"
                    onClick={() => revokeApiKeyMutation.mutate(k.id)}
                    disabled={revokeApiKeyMutation.isPending}
                    aria-label={`Revoke API key ${k.name}`}
                    title="Revoke key"
                    className="h-8 w-8 rounded-full p-0 text-[var(--glass-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </GlassButton>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Instance Admin Settings */}
        {isAdmin ? (
          <section className="glass-surface space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-[var(--glass-accent)]" />
                <h2 className="editorial-serif text-lg font-medium">Instance Administration</h2>
              </div>
              <GlassBadge tone="accent">
                {adminSettingsQuery.data?.deploymentMode ?? "self-hosted"}
              </GlassBadge>
            </div>

            {adminSettingsQuery.isLoading ? (
              <p className="text-xs text-[var(--glass-text-muted)]">Loading instance settings...</p>
            ) : adminSettingsQuery.isError ? (
              <p className="text-xs text-[var(--glass-danger)]">
                {extractApiError(adminSettingsQuery.error, "Could not load instance settings")}
              </p>
            ) : (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div>
                  <label htmlFor="admin-instance-name" className="mb-1 block text-xs font-medium">
                    Instance Name
                  </label>
                  <GlassInput
                    id="admin-instance-name"
                    required
                    maxLength={80}
                    value={instanceName}
                    onChange={(e) => setInstanceName(e.target.value)}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] p-3.5">
                  <input
                    type="checkbox"
                    checked={registrationEnabled}
                    onChange={(e) => setRegistrationEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--travel-accent)]"
                  />
                  <div>
                    <span className="block text-xs font-medium">Allow new user registration</span>
                    <span className="mt-0.5 block text-[11px] text-[var(--glass-text-muted)]">
                      When disabled, only existing users can sign in on the login screen.
                    </span>
                  </div>
                </label>

                <div className="flex justify-end">
                  <GlassButton
                    type="submit"
                    variant="primary"
                    disabled={updateAdminSettingsMutation.isPending}
                  >
                    {updateAdminSettingsMutation.isPending ? "Saving..." : "Save Instance Settings"}
                  </GlassButton>
                </div>
              </form>
            )}
          </section>
        ) : null}

        {/* Sign Out Footer Card */}
        <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="text-sm font-semibold">Sign out of this browser</p>
            <p className="text-xs text-[var(--glass-text-muted)]">
              Clears your local session cookies on this device.
            </p>
          </div>
          <GlassButton variant="danger" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </GlassButton>
        </GlassPanel>
      </div>
    </div>
  );
}
