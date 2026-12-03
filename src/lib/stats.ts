import type { CriterionId, Evaluation, Ratings, Team, UserProfile } from '../types';
import { CRITERIA } from './peer';

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const average = (nums: number[]) => (nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);

/** Exact mean of the six ratings (use for aggregates). */
export const meanOf = (r: Ratings) => average(CRITERIA.map((c) => r[c.id]));

/** Mean rounded to one decimal (use for display). */
export const overallOf = (r: Ratings) => round1(meanOf(r));

export const LOW_SCORE_THRESHOLD = 2.0;

export interface ResultRow {
  member: UserProfile;
  received: Evaluation[];
  perCriterion: Record<CriterionId, number | null>;
  overall: number | null;
  given: number;
  expected: number;
}

/** Dynamically computes a student's aggregate average peer score from their received evaluations. */
export function studentAverageFromReceived(received: Evaluation[]): number | null {
  return received.length ? round1(average(received.map((e) => meanOf(e.ratings)))) : null;
}

/** Returns true when a rated student's aggregate peer score is below the attention threshold. */
export function isBelowAttentionThreshold(
  score: number | null,
  threshold = LOW_SCORE_THRESHOLD,
): boolean {
  return score !== null && score < threshold;
}

/** Adviser-side aggregation: one row per student with averages of the ratings they received. */
export function summarizeResults(members: UserProfile[], evaluations: Evaluation[]): ResultRow[] {
  return members.map((member) => {
    const received = evaluations.filter((e) => e.evaluateeId === member.uid);
    const perCriterion = {} as Record<CriterionId, number | null>;
    for (const c of CRITERIA) {
      perCriterion[c.id] = received.length ? round1(average(received.map((e) => e.ratings[c.id]))) : null;
    }
    return {
      member,
      received,
      perCriterion,
      overall: studentAverageFromReceived(received),
      given: evaluations.filter((e) => e.evaluatorId === member.uid).length,
      expected: Math.max(members.length - 1, 0),
    };
  });
}

export function completion(rows: ResultRow[]) {
  const expected = rows.reduce((s, r) => s + r.expected, 0);
  const given = rows.reduce((s, r) => s + r.given, 0);
  return { given, expected, percent: expected ? Math.round((given / expected) * 100) : 0 };
}

/** Computes team-wide criterion averages and overall team mean across all evaluations. */
export function teamSummary(evaluations: Evaluation[]) {
  const perCriterion = {} as Record<CriterionId, number | null>;
  for (const c of CRITERIA) {
    perCriterion[c.id] = evaluations.length ? round1(average(evaluations.map((e) => e.ratings[c.id]))) : null;
  }
  const overall = evaluations.length ? round1(average(evaluations.map((e) => meanOf(e.ratings)))) : null;
  return { totalEvaluations: evaluations.length, perCriterion, overall };
}

export interface TeamRatingSummary {
  code: string;
  name: string;
  project: string;
  averageRating: number | null;
  exactMean: number | null;
  evaluationCount: number;
  perCriterion: Record<CriterionId, number | null>;
}

export interface ClassPerformanceSummary {
  teams: TeamRatingSummary[];
  classAverage: number | null;
  ratedTeamsCount: number;
  totalEvaluations: number;
}

/**
 * Aggregates average ratings across all of an adviser's teams for a term.
 * Rated teams are sorted highest-to-lowest average rating; unrated teams follow alphabetically.
 */
export function classTeamRatings(
  teams: Team[],
  evaluationsByTeam: Record<string, Evaluation[]>,
): ClassPerformanceSummary {
  const allMeans: number[] = [];

  const summaries: TeamRatingSummary[] = teams.map((team) => {
    const evals = evaluationsByTeam[team.code] ?? [];
    const perCriterion = {} as Record<CriterionId, number | null>;
    for (const c of CRITERIA) {
      perCriterion[c.id] = evals.length ? round1(average(evals.map((e) => e.ratings[c.id]))) : null;
    }
    const means = evals.map((e) => meanOf(e.ratings));
    for (const m of means) allMeans.push(m);
    const exactMean = means.length ? average(means) : null;

    return {
      code: team.code,
      name: team.name,
      project: team.project,
      averageRating: exactMean !== null ? round1(exactMean) : null,
      exactMean,
      evaluationCount: evals.length,
      perCriterion,
    };
  });

  summaries.sort((a, b) => {
    if (a.averageRating === null && b.averageRating === null) return a.name.localeCompare(b.name);
    if (a.averageRating === null) return 1;
    if (b.averageRating === null) return -1;
    if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
    return a.name.localeCompare(b.name);
  });

  const ratedTeamsCount = summaries.filter((t) => t.averageRating !== null).length;

  return {
    teams: summaries,
    classAverage: allMeans.length ? round1(average(allMeans)) : null,
    ratedTeamsCount,
    totalEvaluations: allMeans.length,
  };
}

export interface RatingBandBucket {
  id: 'outstanding' | 'strong' | 'satisfactory' | 'needs-support' | 'at-risk';
  label: string;
  range: string;
  teamCount: number;
  teams: string[];
  tone: 'done' | 'info' | 'todo';
}

/**
 * Groups rated teams into 1–5 performance tiers so advisers can see how average team ratings
 * are distributed across the class.
 */
export function ratingBandDistribution(teams: TeamRatingSummary[]): RatingBandBucket[] {
  const buckets: RatingBandBucket[] = [
    { id: 'at-risk', label: 'At risk', range: '1.0–1.9', teamCount: 0, teams: [], tone: 'todo' },
    { id: 'needs-support', label: 'Needs support', range: '2.0–2.9', teamCount: 0, teams: [], tone: 'todo' },
    { id: 'satisfactory', label: 'Satisfactory', range: '3.0–3.9', teamCount: 0, teams: [], tone: 'info' },
    { id: 'strong', label: 'Strong', range: '4.0–4.4', teamCount: 0, teams: [], tone: 'done' },
    { id: 'outstanding', label: 'Exemplary', range: '4.5–5.0', teamCount: 0, teams: [], tone: 'done' },
  ];

  for (const team of teams) {
    if (team.averageRating === null) continue;
    const avg = team.averageRating;
    const idx = avg >= 4.5 ? 4 : avg >= 4.0 ? 3 : avg >= 3.0 ? 2 : avg >= 2.0 ? 1 : 0;
    buckets[idx].teamCount += 1;
    buckets[idx].teams.push(team.name);
  }

  return buckets;
}

export function toCsv(term: string, rows: ResultRow[], nameOf: (uid: string) => string): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Term', 'Evaluatee', 'Evaluator', ...CRITERIA.map((c) => c.label), 'Overall', 'Strengths', 'Areas to improve'];
  const lines = [header.map(esc).join(',')];
  for (const r of rows) {
    for (const e of r.received) {
      lines.push(
        [
          term,
          r.member.name,
          nameOf(e.evaluatorId),
          ...CRITERIA.map((c) => e.ratings[c.id]),
          overallOf(e.ratings),
          e.strengths,
          e.improvements,
        ]
          .map(esc)
          .join(','),
      );
    }
  }
  return lines.join('\n');
}

