import { createContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export const UserContext = createContext();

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
        const data = await apiRequest("/auth/login", {
            method: "POST",
            body: JSON.stringify(credentials),
        });

        setUser(data.user.username);
        setIsLoggedIn(true);

    } catch (error) {
        console.error("Login failed:", error);
        alert(error.message);
    }
}

  async function logout() {
    await fetch(
      "http://localhost/inventory/server/logout.php",
      {
        credentials: "include"
      }
    );

    setUser("");
    setIsLoggedIn(false);
  }

  useEffect(() => {
    
  }, []);

  async function checkSession() {
    try {
      const response = await fetch(
        "http://localhost/inventory/server/checkSession.php",
        {
          credentials: "include",
        }
      );

      const data = await response.json();

      console.log("Logged in:", data.loggedIn);
      console.log("Username from PHP:", data.user?.username);

      setIsLoggedIn(data.loggedIn);
      setUser(data.loggedIn ? data.user?.username ?? "" : "");

      console.log("Session response:", data);

      setIsLoggedIn(data.loggedIn);
      setUser(data.loggedIn ? data.user?.username ?? "" : "");
    } catch (error) {
      console.error("Session check failed:", error);
      setIsLoggedIn(false);
      setUser("");
    } finally {
      setLoading(false);
    }
  }
  console.log("UserContext username:", user);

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