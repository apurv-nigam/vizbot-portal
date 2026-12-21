import { useNavigate } from "react-router-dom";
import { ArrowLeft, LogOut } from "lucide-react";
import { useUser } from "@/auth/UserProvider";
import { useAuth0 } from "@auth0/auth0-react";

/**
 * The top bar for pages outside a project: stays on screen, shows who is
 * signed in, and always offers Log out. `home` shows the logo instead of a
 * way back to the projects list.
 */
export default function OrgShell({ children, title, home = false }) {
  const navigate = useNavigate();
  const { vizUser } = useUser();
  const { user, logout } = useAuth0();
  const initial = vizUser?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || "?";
  const displayName = vizUser?.name || user?.email?.split("@")[0];

  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-white border-b border-border sticky top-0 z-30">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            {home ? (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
                  <span className="text-white font-semibold text-md">V</span>
                </div>
                <span className="text-xl font-semibold text-text-primary tracking-[-0.3px]">Vizbot</span>
              </div>
            ) : (
              <button onClick={() => navigate("/projects")} className="flex items-center gap-1.5 text-md font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer shrink-0">
                <ArrowLeft size={14} /> Projects
              </button>
            )}
            {title && (
              <>
                <div className="w-px h-5 bg-border" />
                <span className="text-lg font-semibold text-text-primary truncate">{title}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              onClick={() => navigate("/profile")}
              title="Account & organization"
              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-canvas cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-accent-light flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-accent-text">{initial}</span>
              </span>
              <span className="text-left leading-tight hidden sm:block">
                <span className="block text-md font-medium text-text-primary max-w-[200px] truncate">{displayName}</span>
                <span className="block text-sm text-text-muted">Account & organization</span>
              </span>
            </button>
            <div className="w-px h-5 bg-border mx-1" />
            <button
              onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-md text-text-secondary hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <LogOut size={15} /> <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
