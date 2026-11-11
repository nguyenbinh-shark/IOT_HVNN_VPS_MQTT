import React from "react";
import { createRoot } from "react-dom/client";
import Dashboard from "./dashboard";
import "./globals.css";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<Dashboard userName="Công nhân Vận hành" staticMode />);
}
