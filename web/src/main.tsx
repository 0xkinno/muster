import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/geist";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./styles/index.css";
import Root from "./Root";
import { WalletProvider } from "./hooks/useWallet";
import { TxProvider } from "./hooks/useTx";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <WalletProvider>
          <TxProvider>
            <Root />
          </TxProvider>
        </WalletProvider>
      </BrowserRouter>
    </MotionConfig>
  </React.StrictMode>,
);
