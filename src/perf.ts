/**
 * Rendimiento medido EN el dispositivo, para el reporte de "¿Algo que debamos mejorar?" (22/12/2026: en un Galaxy A06
 * "todo va lento", en la app y en su Chrome, y en la PC no; desde acá no hay forma de medir la placa gráfica de ese
 * celular). No manda nada solo: se suma al reporte que escribe el jugador. Nada personal.
 * - toques: de tocar a ver el cambio en pantalla (Event Timing; incluye dibujar y la GPU).
 * - cuadros largos: más de 50 ms del hilo principal (Long Animation Frames) y cuánto de eso fue JS.
 * - desplazar: cuadros mientras se desplaza (requestAnimationFrame solo durante el desplazamiento).
 * - compu: cuánto tarda en pensar cada jugada (lo anota useComputer).
 * Cuesta casi nada: los observadores los llena el navegador y el conteo del desplazamiento corre solo mientras dura.
 */

const KEEP = 60;
const taps = new Map<number, number>();
const ai: number[] = [];
const loaf = { n: 0, max: 0, total: 0, script: 0 };
const scroll = { frames: 0, slow: 0, stalls: 0, ms: 0 };
let started = false;

function push(list: number[], v: number) {
  list.push(v);
  if (list.length > KEEP) list.shift();
}

/** Cuánto tardó la compu en elegir una jugada (ms). */
export function recordAi(ms: number): void {
  push(ai, ms);
}

/** Arranca las mediciones (una vez, al abrir). Donde el navegador no las tiene, no se mide y listo. */
export function startPerfProbe(): void {
  if (started || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
  started = true;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as PerformanceEventTiming[]) {
        if (!e.interactionId) continue;
        // Un toque son varios eventos (pointerdown, pointerup, click) con el mismo interactionId: vale el más largo.
        taps.set(e.interactionId, Math.max(taps.get(e.interactionId) ?? 0, e.duration));
        if (taps.size > KEEP) taps.delete(taps.keys().next().value!);
      }
    }).observe({ type: 'event', durationThreshold: 16, buffered: true } as PerformanceObserverInit);
  } catch {
    // Sin Event Timing (Safari viejo): sin toques.
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { scripts?: { duration: number }[] })[]) {
        loaf.n++;
        loaf.max = Math.max(loaf.max, e.duration);
        loaf.total += e.duration;
        loaf.script += (e.scripts ?? []).reduce((t, s) => t + s.duration, 0);
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {
    // Sin Long Animation Frames (fuera de Chrome): sin cuadros largos.
  }
  // Cuadros mientras se desplaza: solo los intervalos en los que hubo desplazamiento (no la cola quieta, que daría
  // mejor número) y sin el primero (mide desde el evento). Los de más de 250 ms son trabones (se cuentan aparte), salvo
  // si la app pasó a segundo plano en el medio.
  let sampling = false;
  let lastScroll = 0;
  let moved = false;
  let hid = false;
  document.addEventListener('visibilitychange', () => void (hid = true));
  const onScroll = () => {
    lastScroll = performance.now();
    moved = true;
    if (sampling) return;
    sampling = true;
    let prev = -1;
    hid = false;
    const tick = (t: number) => {
      const d = t - prev;
      if (prev >= 0 && moved && !hid) {
        scroll.frames++;
        scroll.ms += d;
        if (d > 25) scroll.slow++;
        if (d > 250) scroll.stalls++;
      }
      moved = false;
      hid = false;
      prev = t;
      if (t - lastScroll < 300) requestAnimationFrame(tick);
      else sampling = false;
    };
    requestAnimationFrame(tick);
  };
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
}

function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0);
}

/** Nombre de la placa gráfica (ej. "Mali-G52 MC2"): dice si dibuja la GPU o el procesador. */
function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'sin WebGL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name.replace(/\s+/g, ' ').slice(0, 80);
  } catch {
    return '?';
  }
}

/** Una línea para el reporte. */
export function perfReport(): string {
  const t = [...taps.values()];
  const parts = [
    // Event Timing solo anota los toques de 16 ms o más (los más rápidos no cuentan).
    t.length ? `toques≥16ms p50 ${quantile(t, 0.5)} / p90 ${quantile(t, 0.9)} ms (${t.length})` : 'toques sin datos',
    loaf.n
      ? `cuadros largos ${loaf.n} (máx ${Math.round(loaf.max)} ms, JS ${Math.round((100 * loaf.script) / loaf.total)}%)`
      : 'cuadros largos 0',
    scroll.frames
      ? `desplazar ${Math.round((1000 * scroll.frames) / scroll.ms)} cuadros/s, ${Math.round((100 * scroll.slow) / scroll.frames)}% lentos${scroll.stalls ? `, ${scroll.stalls} trabones >250 ms` : ''}`
      : 'desplazar sin datos',
    ai.length ? `compu p50 ${quantile(ai, 0.5)} / máx ${Math.round(Math.max(...ai))} ms (${ai.length})` : 'compu sin datos',
    `${navigator.hardwareConcurrency ?? '?'} núcleos, ${(navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? '?'} GB`,
    `GPU ${gpuName()}`,
  ];
  // Ajustes › "Prueba: efectos livianos" (solo en la de prueba), para comparar con y sin.
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('liviano')) parts.push('efectos livianos');
  return parts.join('; ');
}
