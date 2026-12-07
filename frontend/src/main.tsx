import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import "./styles.css";

const client = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <TooltipProvider delayDuration={200}><AuthProvider><App /></AuthProvider></TooltipProvider>
        {/* outside AuthProvider so a toast survives the session reload after a password change */}
        <Toaster position="bottom-right" closeButton />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
