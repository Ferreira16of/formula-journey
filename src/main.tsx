import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { MotionGlobalConfig } from 'framer-motion';
import './ui/theme.css';
import './ui/broadcast.css';

// só para testes: ?noanim pula as animações de interface
if (import.meta.env.DEV && location.search.includes('noanim')) {
  MotionGlobalConfig.skipAnimations = true;
  document.documentElement.classList.add('noanim');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
