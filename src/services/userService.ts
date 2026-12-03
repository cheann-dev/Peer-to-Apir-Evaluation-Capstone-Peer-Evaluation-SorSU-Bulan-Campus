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
import { MAX_NAME } from '../lib/peer';
import type { AdviserInvite, UserProfile } from '../types';

export const toProfile = (uid: string, data: Record<string, unknown>): UserProfile => ({
  uid,
  name: String(data.name ?? ''),
  email: String(data.email ?? ''),
  role: data.role === 'adviser' ? 'adviser' : 'student',
  studentId: (data.studentId as string | null) ?? null,
  teamId: (data.teamId as string | null) ?? null,
  projectRole: String(data.projectRole ?? 'Member'),
});

/** READ one user profile. */
export async function getProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? toProfile(snap.id, snap.data()) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/** REAL-TIME subscription to a single user profile. */
export function subscribeProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? toProfile(snap.id, snap.data()) : null);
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

/** READ all students of a team (name-sorted). */
export async function listTeamStudents(teamId: string, options?: { fromServer?: boolean }): Promise<UserProfile[]> {
  const path = 'users';
  const q = query(collection(db, 'users'), where('teamId', '==', teamId));
  try {
    const snap = options?.fromServer
      ? await getDocsFromServer(q).catch((err) => {
          if ((err as { code?: string })?.code === 'unavailable') return getDocs(q);
          throw err;
        })
      : await getDocs(q);
    return snap.docs
      .map((d) => toProfile(d.id, d.data()))
      .filter((u) => u.role === 'student')
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/** REAL-TIME subscription to all students of a team. */
export function subscribeTeamStudents(
  teamId: string,
  onData: (students: UserProfile[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    query(collection(db, 'users'), where('teamId', '==', teamId)),
    (snap) => {
      const students = snap.docs
        .map((d) => toProfile(d.id, d.data()))
        .filter((u) => u.role === 'student')
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(students);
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

/** UPDATE own student profile. */
export async function updateProfile(uid: string, fields: { name: string; projectRole: string }) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: fields.name.trim().slice(0, MAX_NAME),
      projectRole: fields.projectRole,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/** UPDATE own adviser display name. */
export async function updateAdviserName(uid: string, name: string) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: name.trim().slice(0, MAX_NAME),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/** UPDATE own team (only allowed while the student has no team). */
export async function joinTeam(uid: string, teamCode: string) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), { teamId: teamCode.trim().toUpperCase() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/** REAL-TIME subscription to adviser invites (advisers / bootstrap admin only). */
export function subscribeAdviserInvites(
  onData: (invites: AdviserInvite[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'adviserInvites';
  return onSnapshot(
    collection(db, 'adviserInvites'),
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            email: String(data.email ?? d.id),
            addedBy: String(data.addedBy ?? ''),
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
          };
        })
        .sort((a, b) => a.email.localeCompare(b.email));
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

/** CREATE an adviser invite record. */
export async function addAdviserInvite(email: string, addedBy: string) {
  const normalized = email.trim().toLowerCase();
  const path = `adviserInvites/${normalized}`;
  try {
    await setDoc(doc(db, 'adviserInvites', normalized), {
      email: normalized,
      addedBy,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/** DELETE an adviser invite record. */
export async function removeAdviserInvite(email: string) {
  const normalized = email.trim().toLowerCase();
  const path = `adviserInvites/${normalized}`;
  try {
    await deleteDoc(doc(db, 'adviserInvites', normalized));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
