import type {} from 'react-grab';
if (import.meta.env.DEV && !window.__REACT_GRAB_DISABLED__) {
  void import('react-grab/core').then(({ init }) => {
    window.__REACT_GRAB__ ??= init({ telemetry: false });
  });
}
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { App } from './app/App';
import './styles/theme.css';

import { initialize } from './app/lifecycle';
initialize();
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
