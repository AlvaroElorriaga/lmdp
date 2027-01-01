import { matchesAny } from './norm';
import type { ConocesQ } from '../types';

/** ¿Me conoces?: ¿está bien contestada? */
export function conocesRight(q: ConocesQ, a: any) {
  if (a == null || a === '') return false;
  switch (q.type) {
    case 'numero': return Number(a) === Number(q.answer);
    case 'hora': {
      const m = (x: string) => { const [h, mi] = String(x).split(':').map(Number); return h * 60 + mi; };
      const d = Math.abs(m(a) - m(String(q.answer)));
      return Math.min(d, 1440 - d) <= 15;
    }
    case 'texto': return matchesAny(String(a), q.accepted ?? [String(q.answer)]);
    // Hay preguntas guardadas con un espacio de más en la respuesta buena (lo mete el teclado del móvil).
    default: return String(a).trim() === String(q.answer).trim();
  }
}

/** Aciertos de alguien. Se cuentan con sus respuestas, para que cuadren con lo que se ve pregunta a pregunta. */
export function conocesHits(questions: ConocesQ[], g: { score: number; detail?: any }) {
  const answers = g.detail?.answers;
  return answers ? questions.filter((q, i) => conocesRight(q, answers[i])).length : g.score;
}
