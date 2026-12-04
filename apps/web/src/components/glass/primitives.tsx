import { X } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useEffect,
} from "react";

export function GlassPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`glass-surface ${className}`}>{children}</div>;
}

export function GlassCard({
  children,
  className = "",
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div className={`glass-card ${interactive ? "glass-card-interactive" : ""} ${className}`}>
      {children}
    </div>
  );
}

export function GlassPill({
  children,
  className = "",
  hero = false,
}: {
  children: ReactNode;
  className?: string;
  hero?: boolean;
}) {
  return (
    <div className={`${hero ? "liquid-chrome-hero" : "liquid-chrome glass-pill"} ${className}`}>
      {children}
    </div>
  );
}

export interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "primary" | "accent" | "danger" | "ghost" | "hero";
  size?: "sm" | "md" | "lg";
}

export function GlassButton({
  variant = "default",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}: GlassButtonProps) {
  const sizeClass =
    size === "sm"
      ? "px-3 py-1.5 text-xs"
      : size === "lg"
        ? "px-5 py-2.5 text-sm"
        : "px-3.5 py-2 text-sm";

  const variantClass =
    variant === "primary"
      ? "glass-button-primary"
      : variant === "accent"
        ? "glass-button-accent"
        : variant === "danger"
          ? "glass-button-danger"
          : variant === "ghost"
            ? "glass-button-ghost"
            : variant === "hero"
              ? "liquid-chrome-hero border-transparent"
              : "";

  return (
    <button
      type={type}
      className={`glass-button ${sizeClass} ${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function GlassInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`glass-input ${className}`} {...rest} />;
}

export function GlassTextarea({
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`glass-input ${className}`} {...rest} />;
}

export function GlassSelect({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`glass-input ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function GlassBadge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  const toneClasses: Record<typeof tone, string> = {
    neutral: "glass-badge-neutral",
    accent: "glass-badge-accent",
    success: "glass-badge-success",
    warning: "glass-badge-warning",
    danger: "glass-badge-danger",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-lg",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
      />
      <div
        className={`glass-modal relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--card-border)] px-6 py-4">
          <div className="min-w-0">
            <h2 className="editorial-serif truncate text-lg font-medium tracking-tight">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-[var(--glass-text-muted)]">{subtitle}</p>
            ) : null}
          </div>
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={onClose}
            aria-label="Close modal"
            className="h-8 w-8 rounded-full p-0"
          >
            <X className="h-4 w-4" />
          </GlassButton>
        </div>
        <div className="glass-scroll overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="glass-card flex flex-col items-center justify-center px-5 py-8 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg-subtle)] text-[var(--glass-accent)]">
        {icon}
      </div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-[var(--glass-text-muted)]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
