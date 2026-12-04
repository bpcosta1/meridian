import { Compass } from "lucide-react";
import { AuthScreen, InviteAcceptView } from "./components/auth/AuthScreen";
import { AppNavChrome } from "./components/shell/AppNavChrome";
import { PublicTripView } from "./components/trips/PublicTripView";
import { useAuth } from "./lib/auth";
import { useRoute } from "./lib/router";
import { ExplorePage } from "./pages/ExplorePage";
import { GlobalWalletPage } from "./pages/GlobalWalletPage";
import { HomePage } from "./pages/HomePage";
import { ProfilePage } from "./pages/ProfilePage";
import { TripDetailPage } from "./pages/TripDetailPage";
import { TripMapPage } from "./pages/TripMapPage";

export function App() {
  const { user, isLoading } = useAuth();
  const { route, search, navigate } = useRoute();

  if (route.kind === "share") {
    return (
      <div className="h-screen w-screen overflow-hidden">
        <PublicTripView shareToken={route.shareToken} onNavigateHome={() => navigate("/")} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)]">
        <div className="glass-surface flex items-center gap-2.5 px-5 py-3 text-sm font-medium">
          <Compass className="h-4 w-4 animate-pulse text-[var(--travel-accent)]" />
          <span>Loading Meridian...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen inviteToken={route.kind === "invite" ? route.token : undefined} />;
  }

  if (route.kind === "invite") {
    return (
      <InviteAcceptView
        token={route.token}
        onAccepted={(tripId) => navigate(`/trips/${tripId}`, true)}
        onCancel={() => navigate("/", true)}
      />
    );
  }

  if (route.kind === "tripMap") {
    return <TripMapPage tripId={route.tripId} searchQueryString={search} onNavigate={navigate} />;
  }

  if (route.kind === "trip") {
    return (
      <TripDetailPage tripId={route.tripId} searchQueryString={search} onNavigate={navigate} />
    );
  }

  return (
    <>
      {route.kind === "explore" ? (
        <ExplorePage searchQueryString={search} onNavigate={navigate} />
      ) : route.kind === "wallet" ? (
        <GlobalWalletPage onNavigate={navigate} />
      ) : route.kind === "profile" ? (
        <ProfilePage />
      ) : (
        <HomePage onNavigate={navigate} />
      )}
      <AppNavChrome route={route} onNavigate={navigate} />
    </>
  );
}
