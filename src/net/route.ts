import type { DataConnection } from 'peerjs';
import type { Place } from './servers';

/** Cómo conectó la última partida en red de esta sesión, para el reporte ("¿anduvo el TURN?"). Sin IP de nadie. */
let last = '';

export function routeReport(): string {
  return last || 'sin red';
}

const HOW: Record<string, string> = { host: 'misma red', srflx: 'directa', prflx: 'directa', relay: 'TURN' };

type Stat = { id: string; type: string; selectedCandidatePairId?: string; localCandidateId?: string; remoteCandidateId?: string; candidateType?: string; nominated?: boolean; state?: string };

/** De las estadísticas de WebRTC: por dónde van los datos. */
export function routeOf(stats: Iterable<Stat>): string {
  const all = new Map([...stats].map((s) => [s.id, s]));
  const chosen = [...all.values()].find((s) => s.type === 'transport' && s.selectedCandidatePairId)?.selectedCandidatePairId;
  const pair = (chosen && all.get(chosen)) || [...all.values()].find((s) => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
  if (!pair) return '?';
  const types = [pair.localCandidateId, pair.remoteCandidateId].map((id) => all.get(id ?? '')?.candidateType ?? '');
  const worst = ['relay', 'srflx', 'prflx', 'host'].find((t) => types.includes(t));
  return HOW[worst ?? ''] ?? '?';
}

/** Anota por qué servidor se encontraron y por dónde van los datos, un rato después de abrir (ICE puede mejorar). */
export function watchRoute(c: DataConnection, kind: Place['kind']): void {
  c.on('open', () => {
    last = `servidor ${kind}`;
    setTimeout(() => {
      const pc = c.peerConnection as RTCPeerConnection | undefined;
      if (!c.open || !pc?.getStats) return;
      pc.getStats().then(
        (r) => {
          const list: Stat[] = [];
          r.forEach((s: Stat) => list.push(s));
          last = `servidor ${kind} · ${routeOf(list)}`;
        },
        () => {},
      );
    }, 3000);
  });
}
