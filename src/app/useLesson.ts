import { useEffect, useState } from 'react';
import type { LessonId } from '../ui/lessons';

/** Lecciones con mesa o preguntas (la partida guiada es una partida común con consejos). */
export type LessonRun = Exclude<LessonId, 'partida'>;

/** La lección abierta. Entra en el historial: el botón "atrás" del celular sale de la lección. */
export function useLesson(startGuided: () => void) {
  const [lesson, setLesson] = useState<LessonRun | null>(null);
  const inLesson = lesson !== null;

  useEffect(() => {
    if (!inLesson) return;
    const onPop = () => setLesson(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [inLesson]);

  function openLesson(id: LessonId) {
    if (id === 'partida') {
      if (window.history.state?.trucoLesson) window.history.replaceState(null, '');
      setLesson(null);
      return startGuided();
    }
    if (lesson) window.history.replaceState({ trucoLesson: id }, '');
    else window.history.pushState({ trucoLesson: id }, '');
    setLesson(id);
  }

  function closeLesson() {
    if (window.history.state?.trucoLesson) window.history.back();
    else setLesson(null);
  }

  return { lesson, openLesson, closeLesson };
}
