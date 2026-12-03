import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { evaluationId, MAX_COMMENT } from '../lib/peer';
import type { Evaluation, Ratings, Term } from '../types';

const toDate = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null);

const toEvaluation = (id: string, d: Record<string, unknown>): Evaluation => ({
  id,
  teamId: String(d.teamId),
  term: d.term === 'Final' ? 'Final' : 'Midterm',
  evaluatorId: String(d.evaluatorId),
  evaluateeId: String(d.evaluateeId),
  ratings: d.ratings as Ratings,
  strengths: String(d.strengths ?? ''),
  improvements: String(d.improvements ?? ''),
  createdAt: toDate(d.createdAt),
  updatedAt: toDate(d.updatedAt),
});

/**
 * READ – evaluations the signed-in student WROTE.
 * PRIVACY: this query is the only evaluation query a student ever runs, and the Firestore
 * Security Rules refuse any read where evaluatorId is not the signed-in user.
 */
export async function listWrittenBy(evaluatorId: string): Promise<Evaluation[]> {
  const path = 'evaluations';
  try {
    const snap = await getDocs(query(collection(db, 'evaluations'), where('evaluatorId', '==', evaluatorId)));
    return snap.docs
      .map((d) => toEvaluation(d.id, d.data()))
      .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/** REAL-TIME subscription to evaluations written by the signed-in student. */
export function subscribeWrittenBy(
  evaluatorId: string,
  onData: (evaluations: Evaluation[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'evaluations';
  return onSnapshot(
    query(collection(db, 'evaluations'), where('evaluatorId', '==', evaluatorId)),
    (snap) => {
      const list = snap.docs
        .map((d) => toEvaluation(d.id, d.data()))
        .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export async function getWritten(
  evaluatorId: string,
  evaluateeId: string,
  term: Term,
): Promise<Evaluation | null> {
  const id = evaluationId(evaluatorId, evaluateeId, term);
  const path = `evaluations/${id}`;
  try {
    const snap = await getDoc(doc(db, 'evaluations', id));
    return snap.exists() ? toEvaluation(snap.id, snap.data()) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export interface EvaluationInput {
  teamId: string;
  term: Term;
  evaluatorId: string;
  evaluateeId: string;
  ratings: Ratings;
  strengths: string;
  improvements: string;
}

/** CREATE or UPDATE (one evaluation per evaluator + teammate + term). */
export async function saveEvaluation(input: EvaluationInput): Promise<'created' | 'updated'> {
  const id = evaluationId(input.evaluatorId, input.evaluateeId, input.term);
  const ref = doc(db, 'evaluations', id);
  const path = `evaluations/${id}`;
  const strengths = input.strengths.trim().slice(0, MAX_COMMENT);
  const improvements = input.improvements.trim().slice(0, MAX_COMMENT);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ratings: input.ratings,
        strengths,
        improvements,
        updatedAt: serverTimestamp(),
      });
      return 'updated';
    }
    await setDoc(ref, {
      teamId: input.teamId,
      term: input.term,
      evaluatorId: input.evaluatorId,
      evaluateeId: input.evaluateeId,
      ratings: input.ratings,
      strengths,
      improvements,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'created';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/** DELETE an evaluation (by author student or owning adviser). */
export async function deleteEvaluation(id: string) {
  const path = `evaluations/${id}`;
  try {
    await deleteDoc(doc(db, 'evaluations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/** READ (adviser only) – every evaluation of a team in one term. */
export async function listForTeam(
  teamId: string,
  term: Term,
  options?: { fromServer?: boolean },
): Promise<Evaluation[]> {
  const path = 'evaluations';
  const q = query(collection(db, 'evaluations'), where('teamId', '==', teamId), where('term', '==', term));
  try {
    const snap = options?.fromServer
      ? await getDocsFromServer(q).catch((err) => {
          if ((err as { code?: string })?.code === 'unavailable') return getDocs(q);
          throw err;
        })
      : await getDocs(q);
    return snap.docs.map((d) => toEvaluation(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * READ (adviser only) – evaluations across all teams owned by the adviser for a given term,
 * using rule-compliant teamId-filtered queries so polling/refresh fetches live Firestore records.
 */
export async function listForTeams(
  teamCodes: string[],
  term: Term,
  options?: { fromServer?: boolean },
): Promise<Record<string, Evaluation[]>> {
  const uniqueCodes = Array.from(new Set(teamCodes.filter(Boolean)));
  if (uniqueCodes.length === 0) return {};

  const entries = await Promise.all(
    uniqueCodes.map(async (code) => [code, await listForTeam(code, term, options)] as const),
  );
  return Object.fromEntries(entries);
}

/** REAL-TIME subscription (adviser only) – every evaluation of a team in one term. */
export function subscribeForTeam(
  teamId: string,
  term: Term,
  onData: (evaluations: Evaluation[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'evaluations';
  return onSnapshot(
    query(collection(db, 'evaluations'), where('teamId', '==', teamId), where('term', '==', term)),
    (snap) => {
      onData(snap.docs.map((d) => toEvaluation(d.id, d.data())));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

/**
 * REAL-TIME subscription (adviser only) – evaluations across all teams owned by the adviser
 * for a given term, using one rule-compliant teamId-filtered listener per team.
 */
export function subscribeForTeams(
  teamCodes: string[],
  term: Term,
  onData: (byTeam: Record<string, Evaluation[]>) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const uniqueCodes = Array.from(new Set(teamCodes.filter(Boolean)));
  if (uniqueCodes.length === 0) {
    onData({});
    return () => {};
  }

  const byTeam: Record<string, Evaluation[]> = {};
  const loaded = new Set<string>();
  const unsubs: Unsubscribe[] = [];

  for (const code of uniqueCodes) {
    byTeam[code] = [];
    const unsub = subscribeForTeam(
      code,
      term,
      (list) => {
        byTeam[code] = list;
        loaded.add(code);
        if (loaded.size === uniqueCodes.length) {
          onData({ ...byTeam });
        }
      },
      onError,
    );
    unsubs.push(unsub);
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

