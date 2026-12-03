import type { ReactNode } from 'react';
import { LOW_SCORE_THRESHOLD } from '../lib/stats';

interface Props {
  tone?: 'done' | 'todo' | 'info' | 'danger' | 'neutral';
  title?: string;
  children: ReactNode;
}

export default function Badge({ tone = 'neutral', title, children }: Props) {
  return (
    <span className={`status-tag ${tone === 'neutral' ? '' : tone}`} title={title}>
      {children}
    </span>
  );
}

/** Color helper for a 1–5 score. */
export const toneForScore = (n: number | null): 'done' | 'info' | 'todo' | 'danger' | 'neutral' =>
  n == null ? 'neutral' : n >= 4 ? 'done' : n >= 3 ? 'info' : n >= LOW_SCORE_THRESHOLD ? 'todo' : 'danger';
