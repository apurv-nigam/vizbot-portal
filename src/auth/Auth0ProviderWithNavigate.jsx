import { Auth0Provider } from "@auth0/auth0-react";
import { useNavigate } from "react-router-dom";

export default function Auth0ProviderWithNavigate({ children }) {
  const navigate = useNavigate();

  const domain = import.meta.env.VITE_AUTH0_DOMAIN;
  const clientId = import.meta.env.VITE_AUTH0_CLIENT_ID;
  const audience = import.meta.env.VITE_AUTH0_AUDIENCE;
  const redirectUri = `${window.location.origin}/callback`;

  const onRedirectCallback = () => {
    navigate("/callback");
  };

  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
      authorizationParams={{
        redirect_uri: redirectUri,
        audience,
      }}
      onRedirectCallback={onRedirectCallback}
      // Stay signed in across reloads and browser restarts, for up to 30 days (Auth0 refresh token)
      useRefreshTokens
      cacheLocation="localstorage"
      // The SDK only tries the saved sign-in while this cookie exists; its default is 1 day
      sessionCheckExpiryDays={30}
    >
      {children}
    </Auth0Provider>
  );
}
