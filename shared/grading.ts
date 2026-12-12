export interface GradeComponentInput {
  score: number;
  maxScore: number;
  weightPercent: number;
}

export interface SubjectEvaluationResult {
  weightedScore: number;
  percentage: number;
  passed: boolean;
}

export interface StudentTermSummary {
  totalScore: number;
  maxPossibleTotal: number;
  average: number;
  passedSubjectsCount: number;
  failedSubjectsCount: number;
  overallStatus: 'passed' | 'conditional' | 'failed';
}

/**
 * Iraqi Private School flexible grade evaluator:
 * Supports customizable exam weights (e.g., Monthly 30%, Midyear 30%, Final 40%, or custom)
 * and stage/subject-specific passing thresholds.
 */
export function evaluateSubjectScore(
  components: GradeComponentInput[],
  subjectMaxScore: number,
  subjectPassingScore: number
): SubjectEvaluationResult {
  if (components.length === 0) {
    return { weightedScore: 0, percentage: 0, passed: false };
  }

  const totalWeight = components.reduce((acc, c) => acc + Math.max(0, c.weightPercent), 0);
  let normalizedScore = 0;

  if (totalWeight > 0) {
    for (const comp of components) {
      const ratio = comp.maxScore > 0 ? comp.score / comp.maxScore : 0;
      normalizedScore += ratio * (comp.weightPercent / totalWeight) * subjectMaxScore;
    }
  } else {
    const sumScores = components.reduce((acc, c) => acc + c.score, 0);
    const sumMax = components.reduce((acc, c) => acc + c.maxScore, 0);
    normalizedScore = sumMax > 0 ? (sumScores / sumMax) * subjectMaxScore : 0;
  }

  const rounded = Math.round(normalizedScore * 100) / 100;
  const pct = subjectMaxScore > 0 ? Math.round((rounded / subjectMaxScore) * 10000) / 100 : 0;

  return {
    weightedScore: rounded,
    percentage: pct,
    passed: rounded >= subjectPassingScore,
  };
}

export function evaluateStudentSummary(
  subjectResults: SubjectEvaluationResult[],
  subjectMaxScores: number[],
  conditionalThresholdCount = 2
): StudentTermSummary {
  if (subjectResults.length === 0) {
    return {
      totalScore: 0,
      maxPossibleTotal: 0,
      average: 0,
      passedSubjectsCount: 0,
      failedSubjectsCount: 0,
      overallStatus: 'failed',
    };
  }

  const totalScore = Math.round(subjectResults.reduce((s, r) => s + r.weightedScore, 0) * 100) / 100;
  const maxPossibleTotal = subjectMaxScores.reduce((s, m) => s + m, 0);
  const average =
    maxPossibleTotal > 0
      ? Math.round((totalScore / maxPossibleTotal) * 10000) / 100
      : 0;
  const passedSubjectsCount = subjectResults.filter((r) => r.passed).length;
  const failedSubjectsCount = subjectResults.length - passedSubjectsCount;

  let overallStatus: 'passed' | 'conditional' | 'failed' = 'passed';
  if (failedSubjectsCount === 0) {
    overallStatus = 'passed';
  } else if (failedSubjectsCount <= conditionalThresholdCount) {
    overallStatus = 'conditional';
  } else {
    overallStatus = 'failed';
  }

  return {
    totalScore,
    maxPossibleTotal,
    average,
    passedSubjectsCount,
    failedSubjectsCount,
    overallStatus,
  };
}
