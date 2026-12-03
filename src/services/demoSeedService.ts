import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, firebaseAppConfig, firestoreDatabaseId } from '../lib/firebase';
import { evaluationId } from '../lib/peer';
import type { Ratings, Role, Term } from '../types';

export interface DemoAccountInfo {
  role: Role;
  name: string;
  email: string;
  password: string;
  teamCode: string;
  projectRole: string;
}

export const DEMO_ACCOUNTS: DemoAccountInfo[] = [
  {
    role: 'adviser',
    name: 'Prof. Maria Santos',
    email: 'adviser@sorsu.edu.ph',
    password: 'adviser123',
    teamCode: 'CAP-CHARLIE',
    projectRole: 'Capstone Adviser',
  },
  {
    role: 'student',
    name: 'Juan Dela Cruz',
    email: 'juan@student.sorsu.edu.ph',
    password: 'student123',
    teamCode: 'CAP-ALPHA',
    projectRole: 'Project Leader / System Analyst',
  },
  {
    role: 'student',
    name: 'Ana Reyes',
    email: 'ana@student.sorsu.edu.ph',
    password: 'student123',
    teamCode: 'CAP-ALPHA',
    projectRole: 'Technical Writer',
  },
  {
    role: 'student',
    name: 'Mark Villanueva',
    email: 'mark@student.sorsu.edu.ph',
    password: 'student123',
    teamCode: 'CAP-ALPHA',
    projectRole: 'Frontend Developer',
  },
  {
    role: 'student',
    name: 'Liza Garcia',
    email: 'liza@student.sorsu.edu.ph',
    password: 'student123',
    teamCode: 'CAP-ALPHA',
    projectRole: 'Backend Developer',
  },
];

interface SeedStudentSpec {
  key: string;
  name: string;
  email: string;
  password: string;
  studentId: string;
  teamId: string;
  projectRole: string;
}

const ALPHA_STUDENTS: SeedStudentSpec[] = [
  {
    key: 'juan',
    name: 'Juan Dela Cruz',
    email: 'juan@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0101',
    teamId: 'CAP-ALPHA',
    projectRole: 'Project Leader / System Analyst',
  },
  {
    key: 'ana',
    name: 'Ana Reyes',
    email: 'ana@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0102',
    teamId: 'CAP-ALPHA',
    projectRole: 'Technical Writer',
  },
  {
    key: 'mark',
    name: 'Mark Villanueva',
    email: 'mark@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0103',
    teamId: 'CAP-ALPHA',
    projectRole: 'Frontend Developer',
  },
  {
    key: 'liza',
    name: 'Liza Garcia',
    email: 'liza@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0104',
    teamId: 'CAP-ALPHA',
    projectRole: 'Backend Developer',
  },
];

const BRAVO_STUDENTS: SeedStudentSpec[] = [
  {
    key: 'carlo',
    name: 'Carlo Mendoza',
    email: 'carlo@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0201',
    teamId: 'CAP-BRAVO',
    projectRole: 'Project Leader / System Analyst',
  },
  {
    key: 'sofia',
    name: 'Sofia Navarro',
    email: 'sofia@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0202',
    teamId: 'CAP-BRAVO',
    projectRole: 'UI/UX Designer',
  },
];

const CHARLIE_STUDENTS: SeedStudentSpec[] = [
  {
    key: 'elena',
    name: 'Elena Ramos',
    email: 'elena@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0301',
    teamId: 'CAP-CHARLIE',
    projectRole: 'Project Leader / System Analyst',
  },
  {
    key: 'marco',
    name: 'Marco Bautista',
    email: 'marco@student.sorsu.edu.ph',
    password: 'student123',
    studentId: '2023-0302',
    teamId: 'CAP-CHARLIE',
    projectRole: 'Backend Developer',
  },
];

async function ensureSecondaryUser(secondaryAuth: Auth, email: string, password: string) {
  try {
    return await createUserWithEmailAndPassword(secondaryAuth, email, password);
  } catch (err) {
    if ((err as { code?: string })?.code === 'auth/email-already-in-use') {
      return signInWithEmailAndPassword(secondaryAuth, email, password);
    }
    throw err;
  }
}

export interface SeedDemoResult {
  teamsCreated: number;
  accountsReady: number;
  evaluationsAdded: number;
}

/**
 * Seeds demo teams, student/adviser accounts, and sample evaluations using a secondary Firebase App
 * instance so the signed-in adviser session remains intact and every write strictly satisfies firestore.rules.
 */
export async function seedDemoWorkspace(adviserUid: string, adviserEmail: string): Promise<SeedDemoResult> {
  const secondaryApp = initializeApp(firebaseAppConfig, `demo-seeder-${Date.now()}`);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = firestoreDatabaseId ? getFirestore(secondaryApp, firestoreDatabaseId) : getFirestore(secondaryApp);

  let teamsCreated = 0;
  let accountsReady = 0;
  let evaluationsAdded = 0;

  try {
    // 1. Ensure current adviser owns CAP-ALPHA and CAP-BRAVO so charts and tables show multi-team comparisons.
    for (const t of [
      { code: 'CAP-ALPHA', name: 'Team Alpha', project: 'Barangay Health Records Portal' },
      { code: 'CAP-BRAVO', name: 'Team Bravo', project: 'Campus Equipment Borrowing System' },
    ]) {
      const teamRef = doc(db, 'teams', t.code);
      const snap = await getDoc(teamRef);
      if (!snap.exists()) {
        await setDoc(teamRef, {
          ...t,
          adviserId: adviserUid,
          createdAt: serverTimestamp(),
        });
        teamsCreated += 1;
      }
    }

    // 2. Approve and provision demo adviser (adviser@sorsu.edu.ph) if signing in with another adviser email.
    const demoAdvEmail = 'adviser@sorsu.edu.ph';
    if (adviserEmail.trim().toLowerCase() !== demoAdvEmail) {
      const inviteRef = doc(db, 'adviserInvites', demoAdvEmail);
      const inviteSnap = await getDoc(inviteRef);
      if (!inviteSnap.exists()) {
        await setDoc(inviteRef, {
          email: demoAdvEmail,
          addedBy: adviserUid,
          createdAt: serverTimestamp(),
        });
      }

      const advCred = await ensureSecondaryUser(secondaryAuth, demoAdvEmail, 'adviser123');
      const advProfileRef = doc(secondaryDb, 'users', advCred.user.uid);
      const advProfileSnap = await getDoc(advProfileRef);
      if (!advProfileSnap.exists()) {
        await setDoc(advProfileRef, {
          name: 'Prof. Maria Santos',
          email: demoAdvEmail,
          role: 'adviser',
          studentId: null,
          teamId: null,
          projectRole: 'Capstone Adviser',
          createdAt: serverTimestamp(),
        });
      }
      accountsReady += 1;

      const charlieRef = doc(secondaryDb, 'teams', 'CAP-CHARLIE');
      const charlieSnap = await getDoc(charlieRef);
      if (!charlieSnap.exists()) {
        await setDoc(charlieRef, {
          code: 'CAP-CHARLIE',
          name: 'Team Charlie',
          project: 'Smart Campus Queue & Scheduling Portal',
          adviserId: advCred.user.uid,
          createdAt: serverTimestamp(),
        });
        teamsCreated += 1;
      }
    }

    // 3. Create/verify demo student accounts across CAP-ALPHA, CAP-BRAVO, and CAP-CHARLIE.
    const allStudents = [...ALPHA_STUDENTS, ...BRAVO_STUDENTS, ...CHARLIE_STUDENTS];
    const uidByKey: Record<string, string> = {};
    const teamByKey: Record<string, string> = {};

    for (const s of allStudents) {
      const teamSnap = await getDoc(doc(db, 'teams', s.teamId));
      if (!teamSnap.exists()) continue;

      const cred = await ensureSecondaryUser(secondaryAuth, s.email, s.password);
      uidByKey[s.key] = cred.user.uid;

      const userRef = doc(secondaryDb, 'users', cred.user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          name: s.name,
          email: s.email,
          role: 'student',
          studentId: s.studentId,
          teamId: s.teamId,
          projectRole: 'Member',
          createdAt: serverTimestamp(),
        });
        await updateDoc(userRef, {
          projectRole: s.projectRole,
        });
        teamByKey[s.key] = s.teamId;
      } else {
        teamByKey[s.key] = String(userSnap.data().teamId ?? '');
      }
      accountsReady += 1;
    }

    // 4. Submit realistic Midterm & Final evaluations so student & adviser dashboards have live data.
    const sampleEvaluations: Array<{
      from: string;
      to: string;
      teamId: string;
      term: Term;
      ratings: Ratings;
      strengths: string;
      improvements: string;
    }> = [
      {
        from: 'ana',
        to: 'juan',
        teamId: 'CAP-ALPHA',
        term: 'Midterm',
        ratings: { contribution: 5, quality: 4, communication: 5, teamwork: 5, reliability: 4, initiative: 5 },
        strengths: 'Keeps the team organized and always shares clear task lists ahead of sprint reviews.',
        improvements: 'Could delegate a bit more testing work instead of taking on extra tasks alone.',
      },
      {
        from: 'mark',
        to: 'juan',
        teamId: 'CAP-ALPHA',
        term: 'Midterm',
        ratings: { contribution: 4, quality: 4, communication: 4, teamwork: 5, reliability: 4, initiative: 4 },
        strengths: 'Very supportive leader who explains system requirements clearly to the frontend team.',
        improvements: 'Please post meeting notes sooner after each weekly consultation with our adviser.',
      },
      {
        from: 'juan',
        to: 'ana',
        teamId: 'CAP-ALPHA',
        term: 'Midterm',
        ratings: { contribution: 4, quality: 5, communication: 4, teamwork: 4, reliability: 5, initiative: 4 },
        strengths: 'Capstone documentation is neat, well-structured, and consistently submitted on time.',
        improvements: 'Share draft chapters slightly earlier so teammates can review diagrams together.',
      },
      {
        from: 'liza',
        to: 'mark',
        teamId: 'CAP-ALPHA',
        term: 'Midterm',
        ratings: { contribution: 4, quality: 5, communication: 4, teamwork: 4, reliability: 4, initiative: 5 },
        strengths: 'Responsive UI layouts match our Figma wireframes cleanly across desktop and mobile.',
        improvements: 'Add loading states earlier when connecting new form screens to Firestore queries.',
      },
      {
        from: 'juan',
        to: 'liza',
        teamId: 'CAP-ALPHA',
        term: 'Final',
        ratings: { contribution: 5, quality: 5, communication: 4, teamwork: 5, reliability: 5, initiative: 4 },
        strengths: 'Database queries and security rules held up cleanly during final capstone dry runs.',
        improvements: 'Document API edge cases in the appendix before the final panel defense.',
      },
      {
        from: 'carlo',
        to: 'sofia',
        teamId: 'CAP-BRAVO',
        term: 'Midterm',
        ratings: { contribution: 4, quality: 4, communication: 3, teamwork: 4, reliability: 3, initiative: 4 },
        strengths: 'Creates clean, accessible screen prototypes that clarify the borrowing workflow.',
        improvements: 'Check in more frequently on chat when component spacing updates are uploaded.',
      },
      {
        from: 'sofia',
        to: 'carlo',
        teamId: 'CAP-BRAVO',
        term: 'Midterm',
        ratings: { contribution: 4, quality: 3, communication: 4, teamwork: 4, reliability: 4, initiative: 3 },
        strengths: 'Coordinates sprint check-ins and keeps the equipment catalog backlog prioritized.',
        improvements: 'Break backend tasks into smaller milestones so blockers surface earlier.',
      },
      {
        from: 'elena',
        to: 'marco',
        teamId: 'CAP-CHARLIE',
        term: 'Midterm',
        ratings: { contribution: 5, quality: 4, communication: 5, teamwork: 5, reliability: 5, initiative: 4 },
        strengths: 'Queue notifications work reliably and code commits include helpful summaries.',
        improvements: 'Include quick test instructions whenever pushing new Firestore indexes.',
      },
    ];

    const studentByKey = Object.fromEntries(allStudents.map((s) => [s.key, s]));

    for (const item of sampleEvaluations) {
      const fromUid = uidByKey[item.from];
      const toUid = uidByKey[item.to];
      if (!fromUid || !toUid) continue;
      if (teamByKey[item.from] !== item.teamId || teamByKey[item.to] !== item.teamId) continue;

      const sender = studentByKey[item.from];
      await signInWithEmailAndPassword(secondaryAuth, sender.email, sender.password);

      const id = evaluationId(fromUid, toUid, item.term);
      const evalRef = doc(secondaryDb, 'evaluations', id);
      const existing = await getDoc(evalRef);
      if (!existing.exists()) {
        await setDoc(evalRef, {
          teamId: item.teamId,
          term: item.term,
          evaluatorId: fromUid,
          evaluateeId: toUid,
          ratings: item.ratings,
          strengths: item.strengths,
          improvements: item.improvements,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        evaluationsAdded += 1;
      }
    }

    return { teamsCreated, accountsReady, evaluationsAdded };
  } finally {
    await signOut(secondaryAuth).catch(() => undefined);
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}
