import { useState } from 'react';
import { MAX_CONTACT, MAX_MESSAGE, queueReport, reportMeta, sendReport, type Report } from '../feedback';

type Status = 'editing' | 'sending' | 'sent' | 'queued' | 'error';

/**
 * "¿Algo que debamos mejorar?": un mensaje (y un contacto opcional) que llega por mail sin salir de la app. Se
 * adjuntan datos técnicos (versión, celular, pantalla, modo de juego, últimas jugadas) para poder encontrar el error.
 */
export function FeedbackModal({ extra, onClose }: { extra: Record<string, string>; onClose: () => void }) {
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<Status>('editing');

  async function send() {
    const report: Report = {
      message: message.trim(),
      contact: contact.trim(),
      meta: reportMeta(extra),
      at: new Date().toISOString(),
      ...(website ? { website } : {}),
    };
    setStatus('sending');
    const r = await sendReport(report);
    if (r === 'ok') setStatus('sent');
    else if (r === 'offline') {
      queueReport(report);
      setStatus('queued');
    } else setStatus('error');
  }

  const done = status === 'sent' || status === 'queued';
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Reportar" onClick={onClose}>
      <div className="modal-body feedback" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
        <h2>¿Algo que debamos mejorar?</h2>
        {done ? (
          <>
            <p className="feedback-done">
              {status === 'sent'
                ? '¡Gracias! Ya nos llegó.'
                : 'No hay conexión: quedó guardado y se manda solo cuando vuelva internet. ¡Gracias!'}
            </p>
            <button type="button" className="primary big" onClick={onClose}>
              Volver
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim() && status !== 'sending') void send();
            }}
          >
            <label className="feedback-field">
              <span>Contanos qué pasó o qué te gustaría</span>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={MAX_MESSAGE}
                rows={5}
                placeholder="Ej.: canté envido y no me dejó declarar…"
                autoFocus
              />
            </label>
            <label className="feedback-field">
              <span>Tu nombre o contacto (opcional, para responderte)</span>
              <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={MAX_CONTACT} autoComplete="email" />
            </label>
            {/* Trampa para robots: oculto para las personas. */}
            <input
              className="feedback-trap"
              tabIndex={-1}
              aria-hidden="true"
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <p className="feedback-note">
              Se adjuntan la versión, el modelo de celular, la pantalla y las últimas jugadas, para encontrar el error.
            </p>
            {status === 'error' && <p className="feedback-error">No se pudo mandar. Probá de nuevo más tarde.</p>}
            <div className="feedback-actions">
              <button type="button" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="primary" disabled={!message.trim() || status === 'sending'}>
                {status === 'sending' ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
