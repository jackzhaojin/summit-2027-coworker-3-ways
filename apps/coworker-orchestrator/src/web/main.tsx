import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
// The shared look (tokens and font faces), then the dashboard's own styles, which map onto it.
import "../../../../packages/theme/theme.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
