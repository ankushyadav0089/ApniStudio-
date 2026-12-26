import { useEffect, useState } from "react";
import LandingPage from "./pages/LandingPage/LandingPage";
import LoginModal from "./features/auth/components/LoginModal";
import DashboardPage from "./pages/DashboardPage/DashboardPage";
import EditorPage from "./pages/EditorPage/EditorPage";
import { authClient } from "./services/authClient";

function App() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const handleLocationChange = () => setCurrentPath(window.location.pathname);
    window.addEventListener("popstate", handleLocationChange);
    return () => window.removeEventListener("popstate", handleLocationChange);
  }, []);

  useEffect(() => {
    let active = true;

    authClient.getSession()
      .then(({ data }) => {
        if (active) setAuthenticated(Boolean(data?.session));
      })
      .catch((error) => {
        console.error("Session check failed:", error);
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => { active = false; };
  }, []);

  if (checkingSession) {
    return <div style={{ minHeight: "100vh", background: "#090a10" }} />;
  }

  if (authenticated) {
    const editorMatch = currentPath.match(/^\/editor\/([^/]+)\/?$/);
    if (editorMatch) {
      return (
        <EditorPage
          key={editorMatch[1]}
          projectId={decodeURIComponent(editorMatch[1])}
          onBack={() => {
            window.history.pushState({}, "", "/");
            setCurrentPath("/");
          }}
        />
      );
    }
    return <DashboardPage />;
  }

  return (
    <>
      <LandingPage onGetStarted={() => setLoginOpen(true)} />
      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} />}
    </>
  );
}

export default App;
