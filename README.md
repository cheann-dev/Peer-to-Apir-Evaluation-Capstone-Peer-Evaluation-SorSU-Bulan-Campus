# PeerCheck – Peer Evaluation for IT Capstone Teams

PeerCheck is a role-based web application built with **React, TypeScript, Vite, Firebase Authentication, and Cloud Firestore** for Sorsogon State University (CICT, Bulan Campus) IT Capstone teams.

Students evaluate their teammates across six criteria (**Contribution, Quality of Work, Communication, Teamwork, Reliability, and Initiative**) for **Midterm** and **Final** periods. Evaluations are strictly private: students can only read and manage evaluations they personally authored, never evaluations written about them. Only the team's assigned adviser can view aggregated and individual evaluation results.

---

## Tech Stack

- **Frontend:** React 19, TypeScript (TSX), Vite, React Router DOM, Lucide Icons, CSS3 + Tailwind CSS v4
- **Backend-as-a-Service:** Firebase Authentication (Email/Password & Google Sign-In), Cloud Firestore (real-time `onSnapshot` listeners + hardened security rules)
- **Testing & Quality:** Vitest, TypeScript (`tsc --noEmit`), ESLint (`@firebase/eslint-plugin-security-rules`)
- **Hosting / CI:** Vercel (`vercel.json` SPA rewrites), GitHub Actions (`.github/workflows/ci.yml`)

---

## Project Structure

```
.
├── .env.example                 # Firebase environment variable template
├── .github/workflows/ci.yml     # CI pipeline (typecheck, test, lint:rules, build)
├── eslint.config.js             # ESLint config for Firestore Security Rules
├── firebase-applet-config.json  # Provisioned Firebase config (AI Studio runtime)
├── firebase-blueprint.json      # Firestore schema blueprint
├── firebase.json                # Firebase CLI config (rules & indexes)
├── firestore.indexes.json       # Firestore indexes
├── firestore.rules              # Hardened Firestore Security Rules
├── index.html                   # HTML5 entry point
├── package.json                 # Dependencies & scripts
├── public/                      # Static assets (favicon.svg, sorsu.png)
├── scripts/seed.mjs             # Optional local Admin SDK demo data seeder
├── security_spec.md             # Security invariants & adversarial payload spec
├── tests/firestore.rules.test.ts# Firestore emulator rules tests
├── vercel.json                  # Vercel SPA rewrite configuration
└── src/
    ├── App.tsx                  # Routes and role guards
    ├── main.tsx                 # React root mount
    ├── index.css                # Design tokens, responsive grid, print styles
    ├── types.ts                 # Shared TypeScript interfaces
    ├── components/              # Reusable UI components (AuthShell, Avatar, Badge, ConfirmDialog, EmptyState, ErrorBoundary, ErrorNotice, EvaluationCard, FormField, Header, Layout, PasswordInput, ProgressBar, ProtectedRoute, RatingInput, ResultsTable, Spinner, TeammateCard, TermSwitch, Toast)
    ├── context/AuthContext.tsx  # Real-time Auth + UserProfile state
    ├── hooks/                   # useAsync.ts, useRealtime.ts
    ├── lib/                     # firebase.ts, peer.ts, stats.ts, validation.ts, __tests__/
    ├── pages/                   # Login, Register, CompleteProfile, Dashboard, Evaluate, MyEvaluations, Team, AdviserResults, AdviserTeams, TeamForm, Guide, Setup, NotFound
    └── services/                # authService, userService, teamService, evaluationService
```

---

## Firestore Data Model

| Collection / Document | Fields |
|---|---|
| `users/{uid}` | `name`, `email`, `role` (`student` \| `adviser`), `studentId`, `teamId`, `projectRole`, `createdAt` |
| `teams/{CODE}` | `name`, `project`, `code`, `adviserId`, `createdAt` |
| `evaluations/{evaluatorId}_{evaluateeId}_{term}` | `teamId`, `term` (`Midterm` \| `Final`), `evaluatorId`, `evaluateeId`, `ratings` (`contribution`, `quality`, `communication`, `teamwork`, `reliability`, `initiative`), `strengths`, `improvements`, `createdAt`, `updatedAt` |
| `adviserInvites/{email}` | `email`, `addedBy`, `createdAt` |

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your Firebase Web App credentials (or use the provisioned `firebase-applet-config.json`):
   ```bash
   cp .env.example .env
   ```
3. **Enable Firebase Authentication providers:**
   In Firebase Console → **Authentication → Sign-in method**, enable **Email/Password** (and **Google** if using Google Sign-In).
4. **Deploy Firestore Security Rules:**
   ```bash
   firebase deploy --only firestore:rules
   ```
5. **Approve initial Adviser email (if needed):**
   In Firestore Console, create a document in `adviserInvites/{adviser-email@sorsu.edu.ph}` with `{ email, addedBy, createdAt }`, or sign in with the verified bootstrap administrator email and invite colleagues directly inside **Manage Teams**.
6. **Start the development server:**
   ```bash
   npm run dev
   ```
7. **Run checks & tests:**
   ```bash
   npm run typecheck
   npm test
   npm run lint:rules
   npm run build
   ```

---

## Pushing to GitHub

```bash
git init
git add .
git commit -m "Complete PeerCheck frontend with real-time Firestore and hardened rules"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Never commit `.env`, `.env.local`, or `serviceAccountKey.json`.

---

## Deploying to Vercel

1. Sign in to [Vercel](https://vercel.com) and import your GitHub repository.
2. Vercel auto-detects **Vite** (`npm run build`, output directory `dist`). `vercel.json` is already configured with SPA rewrites so page refreshes on `/dashboard`, `/adviser`, and `/team` work cleanly.
3. Under **Project Settings → Environment Variables**, add:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID` *(leave empty if using the `(default)` Firestore database)*
4. Deploy the project, then copy your `*.vercel.app` domain into **Firebase Console → Authentication → Settings → Authorized domains** so sign-in works on the live URL.
