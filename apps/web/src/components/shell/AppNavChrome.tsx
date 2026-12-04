import { Compass, Home, Ticket, User } from "lucide-react";
import type { AppRoute } from "../../lib/router";

export interface AppNavChromeProps {
  route: AppRoute;
  onNavigate: (path: string) => void;
}

const NAV_ITEMS: Array<{
  kind: "home" | "explore" | "wallet" | "profile";
  label: string;
  path: string;
  icon: typeof Home;
}> = [
  { kind: "home", label: "Home", path: "/", icon: Home },
  { kind: "explore", label: "Explore", path: "/explore", icon: Compass },
  { kind: "wallet", label: "Wallet", path: "/wallet", icon: Ticket },
  { kind: "profile", label: "Profile", path: "/profile", icon: User },
];

export function AppNavChrome({ route, onNavigate }: AppNavChromeProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4"
    >
      <div className="liquid-chrome pointer-events-auto flex items-center gap-1 p-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route.kind === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              onClick={() => onNavigate(item.path)}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition sm:px-4 ${
                active
                  ? "bg-[var(--ink-primary)] text-[var(--ink-fg)] shadow-sm"
                  : "text-[var(--glass-text-muted)] hover:bg-[var(--glass-bg-hover)] hover:text-[var(--glass-text)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
