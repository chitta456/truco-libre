import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { parseReturn, setArrived, type PendingLogin } from './account/handoff';
import { deviceBackend } from './native';
import { startPerfProbe } from './perf';
import { initStorage, read } from './storage';
import './styles/index.css';
import { CrashGuard } from './ui/Crash';
import { GoogleReturnPage } from './ui/GoogleReturn';

// Vuelta de la ventana de Google (iPhone desde el ícono, ver account/handoff.ts): se saca del # y, si la app misma
// fue a Google, la usa directo; si no (la otra ventana, en Safari), se muestra la página que le avisa a la app.
const googleReturn = parseReturn(location.hash);
if (googleReturn) history.replaceState(null, '', location.pathname + location.search);

startPerfProbe();

// Primero lo guardado (en la app de celular se lee de forma asincrónica), después la pantalla.
void deviceBackend()
  .then(initStorage)
  .then(() => {
    const pending = read<PendingLogin>('login');
    const here = !!googleReturn && pending?.id === googleReturn.id && pending.here === true;
    if (here) setArrived(googleReturn);
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <CrashGuard>{googleReturn && !here ? <GoogleReturnPage ret={googleReturn} /> : <App />}</CrashGuard>
      </StrictMode>,
    );
  });
