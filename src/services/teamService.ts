import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { MAX_NAME, MAX_PROJECT } from '../lib/peer';
import type { Team } from '../types';

const toTeam = (id: string, d: Record<string, unknown>): Team => ({
  code: id,
  name: String(d.name ?? ''),
  project: String(d.project ?? ''),
  adviserId: String(d.adviserId ?? ''),
});

/** READ one team by its code (the code is the document id). */
export async function getTeam(code: string): Promise<Team | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const path = `teams/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'teams', normalized));
    return snap.exists() ? toTeam(snap.id, snap.data()) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/** REAL-TIME subscription to one team document. */
export function subscribeTeam(
  code: string,
  onData: (team: Team | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const normalized = code.trim().toUpperCase();
  const path = `teams/${normalized}`;
  return onSnapshot(
    doc(db, 'teams', normalized),
    (snap) => {
      onData(snap.exists() ? toTeam(snap.id, snap.data()) : null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

/** READ the teams owned by an adviser. */
export async function listAdviserTeams(adviserId: string, options?: { fromServer?: boolean }): Promise<Team[]> {
  const path = 'teams';
  const q = query(collection(db, 'teams'), where('adviserId', '==', adviserId));
  try {
    const snap = options?.fromServer
      ? await getDocsFromServer(q).catch((err) => {
          if ((err as { code?: string })?.code === 'unavailable') return getDocs(q);
          throw err;
        })
      : await getDocs(q);
    return snap.docs.map((d) => toTeam(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/** REAL-TIME subscription to the teams owned by an adviser. */
export function subscribeAdviserTeams(
  adviserId: string,
  onData: (teams: Team[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'teams';
  return onSnapshot(
    query(collection(db, 'teams'), where('adviserId', '==', adviserId)),
    (snap) => {
      const list = snap.docs.map((d) => toTeam(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name));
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

/** CREATE a team. The code becomes the document id, so it is unique by design. */
export async function createTeam(adviserId: string, v: { name: string; project: string; code: string }) {
  const code = v.code.trim().toUpperCase();
  const path = `teams/${code}`;
  if (await getTeam(code)) throw new Error('That team code is already used.');
  try {
    await setDoc(doc(db, 'teams', code), {
      name: v.name.trim().slice(0, MAX_NAME),
      project: v.project.trim().slice(0, MAX_PROJECT),
      code,
      adviserId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/** UPDATE a team's name and project (the code never changes). */
export async function updateTeam(code: string, v: { name: string; project: string }) {
  const normalized = code.trim().toUpperCase();
  const path = `teams/${normalized}`;
  try {
    await updateDoc(doc(db, 'teams', normalized), {
      name: v.name.trim().slice(0, MAX_NAME),
      project: v.project.trim().slice(0, MAX_PROJECT),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/** DELETE a team with everything that belongs to it (evaluations, memberships). */
export async function deleteTeamCascade(code: string) {
  const normalized = code.trim().toUpperCase();
  const path = `teams/${normalized}`;
  try {
    const [evals, members] = await Promise.all([
      getDocs(query(collection(db, 'evaluations'), where('teamId', '==', normalized))),
      getDocs(query(collection(db, 'users'), where('teamId', '==', normalized))),
    ]);
    const batch = writeBatch(db);
    evals.docs.forEach((d) => batch.delete(d.ref));
    members.docs.forEach((d) => batch.update(d.ref, { teamId: null }));
    batch.delete(doc(db, 'teams', normalized));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/** Remove a student from a team and delete every evaluation they gave or received. */
export async function removeMember(teamCode: string, uid: string) {
  const normalized = teamCode.trim().toUpperCase();
  const path = `users/${uid}`;
  try {
    const col = collection(db, 'evaluations');
    const [given, received] = await Promise.all([
      getDocs(query(col, where('teamId', '==', normalized), where('evaluatorId', '==', uid))),
      getDocs(query(col, where('teamId', '==', normalized), where('evaluateeId', '==', uid))),
    ]);
    const batch = writeBatch(db);
    const seen = new Set<string>();
    [...given.docs, ...received.docs].forEach((d) => {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        batch.delete(d.ref);
      }
    });
    batch.update(doc(db, 'users', uid), { teamId: null });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
