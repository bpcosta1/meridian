import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Key, LogOut, Plus, Settings, Shield, Trash2, User } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatDateShort } from "../../lib/types";
import { GlassBadge, GlassButton, GlassInput, GlassModal } from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface AccountAdminModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = "profile" | "security" | "keys" | "admin";

export function AccountAdminModal({ open, onClose }: AccountAdminModalProps) {
  const queryClient = useQueryClient();
  const { user, logout, refreshUser, refreshMeta } = useAuth();
  const { pushToast } = useToast();

  const isAdmin = user?.instanceRole === "admin";
  const [activeTab, setActiveTab] = useState<ModalTab>("profile");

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
    if (open && user) {
      setName(user.name);
      setHomeCurrency(user.homeCurrency);
    }
    if (!open) {
      setRevealedToken(null);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      if (!isAdmin && activeTab === "admin") {
        setActiveTab("profile");
      }
    }
  }, [open, user, isAdmin, activeTab]);

  const apiKeysQuery = useQuery({
    queryKey: ["auth", "api-keys"],
    enabled: open && activeTab === "keys",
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
    enabled: open && isAdmin && activeTab === "admin",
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
      queryClient.invalidateQueries({ queryKey: ["auth", "api-keys"] });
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
      queryClient.invalidateQueries({ queryKey: ["auth", "api-keys"] });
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
      queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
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

  async function handleSignOut() {
    await logout();
    onClose();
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

  const tabs: { id: ModalTab; label: string; icon: ReactNode }[] = [
    { id: "profile", label: "Profile", icon: <User className="h-3.5 w-3.5" /> },
    { id: "security", label: "Security", icon: <Shield className="h-3.5 w-3.5" /> },
    { id: "keys", label: "API Keys", icon: <Key className="h-3.5 w-3.5" /> },
    ...(isAdmin
      ? [
          {
            id: "admin" as const,
            label: "Instance Admin",
            icon: <Settings className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Account & Settings"
      subtitle={user?.email}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Tabs */}
        <div className="glass-segment flex-wrap">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                activeTab === tab.id
                  ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
                  : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Profile Tab */}
        {activeTab === "profile" ? (
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="glass-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--glass-text-subtle)]">Signed in as</p>
                <p className="truncate text-xs font-medium">{user?.email}</p>
              </div>
              <GlassBadge tone={isAdmin ? "accent" : "neutral"}>
                {user?.instanceRole ?? "user"}
              </GlassBadge>
            </div>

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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-4">
              <GlassButton variant="danger" size="sm" onClick={handleSignOut}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </GlassButton>
              <GlassButton
                type="submit"
                variant="primary"
                disabled={updateProfileMutation.isPending}
              >
                {updateProfileMutation.isPending ? "Saving..." : "Save Profile"}
              </GlassButton>
            </div>
          </form>
        ) : null}

        {/* Security Tab */}
        {activeTab === "security" ? (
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

            <div className="flex justify-end pt-2">
              <GlassButton
                type="submit"
                variant="primary"
                disabled={changePasswordMutation.isPending}
              >
                {changePasswordMutation.isPending ? "Updating..." : "Change Password"}
              </GlassButton>
            </div>
          </form>
        ) : null}

        {/* API Keys Tab */}
        {activeTab === "keys" ? (
          <div className="space-y-4">
            {revealedToken ? (
              <div className="glass-card space-y-2 border-emerald-400/40 bg-emerald-500/10 p-3.5">
                <p className="text-xs font-semibold text-emerald-300">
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
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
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
              <p className="text-xs text-rose-300">
                {extractApiError(apiKeysQuery.error, "Could not load API keys")}
              </p>
            ) : (apiKeysQuery.data?.length ?? 0) === 0 ? (
              <div className="glass-card p-4 text-center text-xs text-[var(--glass-text-muted)]">
                No personal API keys created yet.
              </div>
            ) : (
              <div className="space-y-2">
                {apiKeysQuery.data?.map((k) => (
                  <div
                    key={k.id}
                    className="glass-card flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs font-semibold">{k.name}</span>
                        <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[var(--glass-text-muted)]">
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
                      className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </GlassButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Instance Admin Tab */}
        {activeTab === "admin" && isAdmin ? (
          adminSettingsQuery.isLoading ? (
            <p className="text-xs text-[var(--glass-text-muted)]">Loading instance settings...</p>
          ) : adminSettingsQuery.isError ? (
            <p className="text-xs text-rose-300">
              {extractApiError(adminSettingsQuery.error, "Could not load instance settings")}
            </p>
          ) : (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--glass-text-muted)]">Deployment Mode</span>
                <GlassBadge tone="accent">
                  {adminSettingsQuery.data?.deploymentMode ?? "self-hosted"}
                </GlassBadge>
              </div>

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

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/12 bg-white/5 p-3">
                <input
                  type="checkbox"
                  checked={registrationEnabled}
                  onChange={(e) => setRegistrationEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sky-400"
                />
                <div>
                  <span className="block text-xs font-medium">Allow new user registration</span>
                  <span className="mt-0.5 block text-[11px] text-[var(--glass-text-muted)]">
                    When disabled, only existing users can sign in on the login screen.
                  </span>
                </div>
              </label>

              <div className="flex justify-end pt-2">
                <GlassButton
                  type="submit"
                  variant="primary"
                  disabled={updateAdminSettingsMutation.isPending}
                >
                  {updateAdminSettingsMutation.isPending ? "Saving..." : "Save Instance Settings"}
                </GlassButton>
              </div>
            </form>
          )
        ) : null}
      </div>
    </GlassModal>
  );
}
