import { createContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export const UserContext = createContext();

/* ============================================================================
 * AUTH ENDPOINT CONFIGURATION — READ BEFORE CHANGING
 * ----------------------------------------------------------------------------
 * The PHP auth endpoints (server/checkSession.php, server/logout.php) have been
 * removed from the frontend. Authentication is being migrated separately, so
 * only POST /auth/login is currently known to exist (it was already wired
 * before this migration).
 *
 * The two routes below are NOT confirmed. While they are null they are never
 * called — the frontend does not guess at paths or response shapes.
 *
 * ----------------------------------------------------------------------------
 * WHAT IS NEEDED FROM inventory-api
 * ----------------------------------------------------------------------------
 * 1) SESSION RESTORE — required to stay logged in after a page refresh.
 *      method + path           e.g. GET /auth/session  or  GET /auth/me
 *      authenticated response  200 with something identifying the user,
 *                              e.g. { loggedIn: true, user: { username } }
 *                              or   { user: { username } }
 *      unauthenticated         either 200 { loggedIn: false } or 401 —
 *                              which one matters, both are handled below
 *      auth mechanism          httpOnly session cookie (we send
 *                              credentials:"include") or a token? If a token,
 *                              how is it stored/sent?
 *
 * 2) LOGOUT
 *      method + path           e.g. POST /auth/logout
 *      success response        e.g. { success: true, message: "Logged out" }
 *      IMPORTANT: if the session is an httpOnly cookie, clearing local state
 *      alone leaves the cookie valid. Without a confirmed logout route the
 *      server-side session cannot be invalidated from the frontend.
 *
 * 3) LOGIN (already wired, please confirm the response shape)
 *      POST /auth/login  body { email, password }
 *      expected          { user: { username } } — the UI reads
 *                        data.user.username for the sidebar name.
 * ==========================================================================*/

const AUTH_ENDPOINTS = {
  login: "/auth/login",
  session: null, // set once confirmed, e.g. "/auth/session"
  logout: null, // set once confirmed, e.g. "/auth/logout"
};

export function UserProvider({ children }) {

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState("");

  async function login(form) {
    const formData = new FormData(form);

    const credentials = {
      email: formData.get("email"),
      password: formData.get("password"),
    };

    try {
      const data = await apiRequest(AUTH_ENDPOINTS.login, {
        method: "POST",
        body: JSON.stringify(credentials),
      });

      setUser(data?.user?.username ?? "");
      setIsLoggedIn(true);

      return { success: true };

    } catch (error) {
      console.error("Login failed:", error);

      return { success: false, message: error.message };
    }
  }

  async function logout() {
    // Only contacts the API when a logout route has been confirmed.
    // See AUTH_ENDPOINTS above.
    if (AUTH_ENDPOINTS.logout) {
      try {
        await apiRequest(AUTH_ENDPOINTS.logout, {
          method: "POST"
        });
      } catch (error) {
        console.error("Logout request failed:", error);
      }
    }

    setUser("");
    setIsLoggedIn(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      // No confirmed session endpoint: start logged out rather than leaving the
      // app stuck on the loading spinner. A refresh therefore returns the user
      // to the login screen until AUTH_ENDPOINTS.session is set.
      if (!AUTH_ENDPOINTS.session) {
        setLoading(false);
        return;
      }

      try {
        const data = await apiRequest(AUTH_ENDPOINTS.session);

        if (cancelled) return;

        // Response mapping must be confirmed with inventory-api before this is relied on.
        setIsLoggedIn(Boolean(data?.loggedIn ?? data?.user));
        setUser(data?.user?.username ?? "");
      } catch (error) {
        if (cancelled) return;

        // 401 simply means "not signed in"; anything else is worth logging.
        console.error("Session restore failed:", error);

        setUser("");
        setIsLoggedIn(false);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <UserContext.Provider
      value={{
        isLoggedIn,
        login, logout,
        loading,
        user
      }}
    >
      {children}
    </UserContext.Provider>
  );
}
