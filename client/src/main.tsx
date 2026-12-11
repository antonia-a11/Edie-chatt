import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { setupInstallableApp } from "./install";
import "./theme.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 0 }, mutations: { retry: 0 } },
});

// "Add to home screen" support: injects the web app manifest (built
// from the bundled icon files) and starts listening for the browser's
// install offer, so Ediechatt can sit on the phone's home screen with
// a standard-size icon and open full-screen like a store app.
setupInstallableApp();

// Service worker (no caching) so Chrome offers installing Ediechatt
// to the home screen with its pink icon.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("missing root element");
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <App />
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
