import { useState } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Loader2, Mail, KeyRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const LAST_EMAIL = "vizbot:last-email";
const CODE_LOGIN = "email";
const PASSWORD_LOGIN = "Username-Password-Authentication";

// Auth0's own page can't offer a code and a password together, so the choice is made here.
export default function SignInPage() {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const [params] = useSearchParams();
  const returnTo = params.get("returnTo") || "/projects";
  const [email, setEmail] = useState(() => localStorage.getItem(LAST_EMAIL) || "");
  const [going, setGoing] = useState(null);

  if (!isLoading && isAuthenticated) return <Navigate to={returnTo} replace />;

  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  function signIn(connection) {
    if (!valid || going) return;
    const address = email.trim().toLowerCase();
    localStorage.setItem(LAST_EMAIL, address);
    setGoing(connection);
    loginWithRedirect({
      appState: { returnTo },
      authorizationParams: { connection, login_hint: address },
    });
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="w-full max-w-[400px]">
        <div className="flex items-center gap-2.5 justify-center mb-8">
          <div className="w-[34px] h-[34px] rounded-lg flex items-center justify-center" style={{ background: "var(--color-accent)" }}>
            <span className="text-white font-extrabold">V</span>
          </div>
          <span className="text-2xl font-bold text-text-primary tracking-[-0.5px]">Vizbot</span>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); signIn(CODE_LOGIN); }}
          className="bg-white border border-border rounded-[14px] p-6 sm:p-7"
        >
          <h1 className="text-3xl font-semibold text-text-primary tracking-[-0.4px]">Sign in</h1>
          <p className="mt-1 text-md text-text-secondary">Use the email address your admin added.</p>

          <label htmlFor="email" className="block mt-6 mb-1.5 text-base font-semibold text-text-secondary">Email address</label>
          <Input
            id="email" type="email" autoComplete="email" autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com"
          />

          <Button type="submit" className="w-full mt-4 gap-2" disabled={!valid || !!going}>
            {going === CODE_LOGIN ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}
            Email me a code
          </Button>
          <Button
            type="button" variant="secondary" className="w-full mt-2.5 gap-2"
            disabled={!valid || !!going} onClick={() => signIn(PASSWORD_LOGIN)}
          >
            {going === PASSWORD_LOGIN ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
            Use a password
          </Button>

          <p className="mt-5 text-sm text-text-muted leading-relaxed">
            We'll email you a 6-digit code. You stay signed in on this device for 30 days.
            No account yet? Ask your organization's admin to add you.
          </p>
        </form>
      </div>
    </div>
  );
}
