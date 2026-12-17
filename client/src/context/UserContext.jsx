
import { createContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export const UserContext = createContext();

export function UserProvider({ children }) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState("");

  // Login
  async function login(form) {
    const formData = new FormData(form);

    const credentials = {
      email: formData.get("email"),
      password: formData.get("password"),
    };

    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials),
      });

      setUser(data?.user?.username ?? "");
      setIsLoggedIn(true);

      return { success: true };
    } catch (error) {
      console.error("Login failed:", error);

      return {
        success: false,
        message: error.message,
      };
    }
  }

  // Restore session when the application starts
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const data = await apiRequest("/auth/me");

        if (cancelled) return;

        setUser(data?.user?.username ?? "");
        setIsLoggedIn(Boolean(data?.user));
      } catch (error) {
        if (cancelled) return;

        setUser("");
        setIsLoggedIn(false);

        // 401 means there is no valid login session.
        if (error.message !== "Not authorized. Please log in." &&
            error.message !== "Invalid or expired token.") {
          console.error("Session restore failed:", error);
        }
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

  // Logout
  async function logout() {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
      });
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      setUser("");
      setIsLoggedIn(false);
    }
  }

  return (
    <UserContext.Provider
      value={{
        isLoggedIn,
        loading,
        user,
        login,
        logout,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}
