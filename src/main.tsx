import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { deviceBackend } from './native';
import { initStorage } from './storage';
import './styles/index.css';

// Primero lo guardado (en la app de celular se lee de forma asincrónica), después la pantalla.
void deviceBackend()
  .then(initStorage)
  .then(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
