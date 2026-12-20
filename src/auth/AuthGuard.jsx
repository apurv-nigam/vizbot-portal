import { useEffect, useState } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useUser } from "@/auth/UserProvider";
import { apiRequest } from "@/lib/api";

export default function AuthGuard({ children }) {
  const { isAuthenticated, isLoading, getAccessTokenSilently } = useAuth0();
  const { vizUser, setUser } = useUser();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const here = window.location.pathname + window.location.search;
      navigate(`/login?returnTo=${encodeURIComponent(here)}`, { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate]);

  // Sign-ins last 30 days, so a reload skips /callback: load the account (role, organization) here
  useEffect(() => {
    if (isLoading || !isAuthenticated || vizUser) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getAccessTokenSilently();
        const data = await apiRequest("/api/v1/auth/sync", { token, method: "POST" });
        if (cancelled) return;
        setUser(data);
        if (!data.org_id && pathname !== "/onboarding") navigate("/onboarding", { replace: true });
      } catch {
        // Let the sign-in page deal with it (expired session, unverified email...)
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isLoading, isAuthenticated, vizUser, getAccessTokenSilently, setUser, navigate, pathname]);

  useEffect(() => {
    if (loadFailed) navigate("/callback", { replace: true });
  }, [loadFailed, navigate]);

  if (isLoading || !isAuthenticated || !vizUser) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-5">
          <div
            className="w-[30px] h-[30px] rounded-lg flex items-center justify-center"
            style={{ background: "var(--color-accent)" }}
          >
            <span className="text-white font-extrabold text-sm">V</span>
          </div>
          <Loader2 size={16} className="animate-spin text-text-muted" />
        </div>
      </div>
    );
  }

  return children;
}
