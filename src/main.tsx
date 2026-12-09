import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initStorage } from './storage';
import './styles.css';

// Primero lo guardado (en la app de celular se va a leer de forma asincrónica), después la pantalla.
void initStorage().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
