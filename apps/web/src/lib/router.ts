import { useCallback, useEffect, useState } from "react";

export type AppRoute =
  | { kind: "home" }
  | { kind: "trip"; tripId: string }
  | { kind: "share"; shareToken: string }
  | { kind: "invite"; token: string };

export function parseRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const shareMatch = clean.match(/^\/share\/([^/]+)$/);
  if (shareMatch?.[1]) {
    return { kind: "share", shareToken: decodeURIComponent(shareMatch[1]) };
  }
  const inviteMatch = clean.match(/^\/invite\/([^/]+)$/);
  if (inviteMatch?.[1]) {
    return { kind: "invite", token: decodeURIComponent(inviteMatch[1]) };
  }
  const tripMatch = clean.match(/^\/trips\/([^/]+)$/);
  if (tripMatch?.[1]) {
    return { kind: "trip", tripId: decodeURIComponent(tripMatch[1]) };
  }
  return { kind: "home" };
}

export function useRoute() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    if (window.location.pathname === path) return;
    if (replace) {
      window.history.replaceState(null, "", path);
    } else {
      window.history.pushState(null, "", path);
    }
    setRoute(parseRoute(path));
  }, []);

  return { route, navigate };
}
