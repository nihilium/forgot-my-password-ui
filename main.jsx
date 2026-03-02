import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import NihiliumVault from "./NihiliumVault.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <NihiliumVault />
  </StrictMode>
);
