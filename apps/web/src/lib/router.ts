import { useCallback, useEffect, useState } from "react";

export type AppRoute =
  | { kind: "home" }
  | { kind: "explore" }
  | { kind: "wallet" }
  | { kind: "profile" }
  | { kind: "trip"; tripId: string }
  | { kind: "tripMap"; tripId: string }
  | { kind: "share"; shareToken: string }
  | { kind: "invite"; token: string };

export function parseRoute(pathname: string): AppRoute {
  const pathOnly = pathname.split("?")[0]?.split("#")[0] ?? "/";
  const clean = pathOnly.replace(/\/+$/, "") || "/";

  if (clean === "/explore") {
    return { kind: "explore" };
  }
  if (clean === "/wallet") {
    return { kind: "wallet" };
  }
  if (clean === "/profile") {
    return { kind: "profile" };
  }

  const shareMatch = clean.match(/^\/share\/([^/]+)$/);
  if (shareMatch?.[1]) {
    return { kind: "share", shareToken: decodeURIComponent(shareMatch[1]) };
  }

  const inviteMatch = clean.match(/^\/invite\/([^/]+)$/);
  if (inviteMatch?.[1]) {
    return { kind: "invite", token: decodeURIComponent(inviteMatch[1]) };
  }

  const tripMapMatch = clean.match(/^\/trips\/([^/]+)\/map$/);
  if (tripMapMatch?.[1]) {
    return { kind: "tripMap", tripId: decodeURIComponent(tripMapMatch[1]) };
  }

  const tripMatch = clean.match(/^\/trips\/([^/]+)$/);
  if (tripMatch?.[1]) {
    return { kind: "trip", tripId: decodeURIComponent(tripMatch[1]) };
  }

  return { kind: "home" };
}

export function useRoute() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [search, setSearch] = useState<string>(() => window.location.search);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
      setSearch(window.location.search);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === path) return;
    if (replace) {
      window.history.replaceState(null, "", path);
    } else {
      window.history.pushState(null, "", path);
    }
    const qIndex = path.indexOf("?");
    const nextPathname = qIndex >= 0 ? path.slice(0, qIndex) : path;
    const nextSearch = qIndex >= 0 ? path.slice(qIndex) : "";
    setRoute(parseRoute(nextPathname));
    setSearch(nextSearch);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  return { route, search, navigate };
}
