import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { setupInstallableApp } from "./install";
import { registerPushServiceWorker } from "./push";
import "./theme.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 0 }, mutations: { retry: 0 } },
});

// "Add to home screen" support: injects the web app manifest (built
// from the bundled icon files) and starts listening for the browser's
// install offer, so Ediechatt can sit on the phone's home screen with
// a standard-size icon and open full-screen like a store app.
setupInstallableApp();

// Push upozornenia + installability: register the service worker
// (client/public/sw.js, served at /sw.js) that shows the incoming-
// call notification when Ediechatt is closed. Subscribing the phone
// happens after sign-in + notification permission (push.ts/App.tsx);
// registering alone asks for nothing.
void registerPushServiceWorker();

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
