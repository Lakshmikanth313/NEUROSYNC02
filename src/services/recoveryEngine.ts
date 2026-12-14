import type {
  CareAlert,
  ClinicalAssessment,
  ConsentSettings,
  DailyLog,
  ExerciseSession,
  ProportionalDomainResult,
  RecoveryIndexRecord,
  RecoveryTrend,
  RehabPlanItem,
} from '../types/neurosync';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function proportionalRecovery(
  baseline: number | null,
  current: number | null,
  maxValue: number,
): ProportionalDomainResult {
  if (baseline === null || current === null || maxValue === baseline) {
    return { available: false, rawValue: null, displayValue: null };
  }
  const rawValue = ((current - baseline) / (maxValue - baseline)) * 100;
  return {
    available: true,
    rawValue,
    displayValue: clamp(rawValue, 0, 100),
  };
}

export function dailyStabilityScore(
  logs: DailyLog[],
  nowMs = Date.now(),
): { available: boolean; score: number | null } {
  const windowStartDate = new Date(nowMs - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const recent = logs.filter((log) => log.logDate >= windowStartDate);
  if (recent.length === 0) {
    return { available: false, score: null };
  }

  const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const mobilityAvg = avg(recent.map((l) => l.mobility));
  const painAvg = avg(recent.map((l) => l.pain));
  const fatigueAvg = avg(recent.map((l) => l.fatigue));
  const spasticityAvg = avg(recent.map((l) => l.spasticity));
  const sleepAvg = avg(recent.map((l) => l.sleepHours));
  const medScore = (recent.filter((l) => l.medicationTaken).length / recent.length) * 100;

  const mobilityScore = clamp((mobilityAvg / 10) * 100, 0, 100);
  const painScore = clamp(((10 - painAvg) / 9) * 100, 0, 100);
  const fatigueScore = clamp(((10 - fatigueAvg) / 9) * 100, 0, 100);
  const spasticityScore = clamp(((10 - spasticityAvg) / 9) * 100, 0, 100);
  const sleepScore =
    sleepAvg >= 7 && sleepAvg <= 9 ? 100 : clamp(100 - Math.abs(sleepAvg - 8) * 12.5, 0, 100);

  const totalScore =
    (mobilityScore + painScore + fatigueScore + spasticityScore + sleepScore + medScore) / 6;

  return { available: true, score: totalScore };
}

export function rehabAdherenceScore(
  sessions: ExerciseSession[],
  plans: RehabPlanItem[],
  nowMs = Date.now(),
): { available: boolean; score: number | null; completedCount: number; prescribedCount: number } {
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const completedCount = sessions.filter((s) => Date.parse(s.completedAt) >= sevenDaysAgoMs).length;
  const prescribedCount = plans.reduce(
    (sum, item) => sum + (item.prescribedSessionsPerWeek > 0 ? item.prescribedSessionsPerWeek : 0),
    0,
  );

  if (prescribedCount <= 0) {
    return { available: false, score: null, completedCount, prescribedCount };
  }

  const rawValue = (completedCount / prescribedCount) * 100;
  return {
    available: true,
    score: clamp(rawValue, 0, 100),
    completedCount,
    prescribedCount,
  };
}

export interface RecoveryComputationInput {
  patientId: string;
  consent: ConsentSettings;
  assessments: ClinicalAssessment[];
  dailyLogs: DailyLog[];
  sessions: ExerciseSession[];
  rehabPlans: RehabPlanItem[];
  previousIndex: RecoveryIndexRecord | null;
  existingAlerts: CareAlert[];
  nowIso?: string;
}

export function computeRecoveryState(input: RecoveryComputationInput): {
  index: RecoveryIndexRecord | null;
  newAlerts: CareAlert[];
} {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  if (!input.consent.healthData || !input.consent.analysis) {
    return { index: null, newAlerts: [] };
  }

  const byScale = (scale: ClinicalAssessment['scale']) =>
    input.assessments
      .filter((a) => a.scale === scale && a.serverValidated)
      .sort((a, b) => Date.parse(a.assessedAt) - Date.parse(b.assessedAt));

  const fma = byScale('fma_ue');
  const barthel = byScale('barthel');
  const berg = byScale('berg');

  const motorBaseline = fma.find((a) => a.type === 'baseline')?.totalScore ?? fma[0]?.totalScore ?? null;
  const motorCurrent = fma.length > 0 ? fma[fma.length - 1].totalScore : null;

  const barthelBaseline =
    barthel.find((a) => a.type === 'baseline')?.totalScore ?? barthel[0]?.totalScore ?? null;
  const barthelCurrent = barthel.length > 0 ? barthel[barthel.length - 1].totalScore : null;

  const bergBaseline =
    berg.find((a) => a.type === 'baseline')?.totalScore ?? berg[0]?.totalScore ?? null;
  const bergCurrent = berg.length > 0 ? berg[berg.length - 1].totalScore : null;

  const sortedLogs = [...input.dailyLogs].sort((a, b) => a.logDate.localeCompare(b.logDate));
  const firstMobility = sortedLogs.length > 0 ? sortedLogs[0].mobility : null;
  const latestMobility = sortedLogs.length > 0 ? sortedLogs[sortedLogs.length - 1].mobility : null;
  const firstMood = sortedLogs.length > 0 ? sortedLogs[0].moodFocus : null;
  const latestMood = sortedLogs.length > 0 ? sortedLogs[sortedLogs.length - 1].moodFocus : null;

  const motorRecovery = proportionalRecovery(motorBaseline, motorCurrent, 66);
  const barthelRecovery = proportionalRecovery(barthelBaseline, barthelCurrent, 100);
  const bergRecovery = proportionalRecovery(bergBaseline, bergCurrent, 56);
  const mobilityRecovery = proportionalRecovery(firstMobility, latestMobility, 10);
  const cognitiveRecovery = proportionalRecovery(firstMood, latestMood, 10);

  let clinicalAvailableCount = 0;
  let clinicalTotal = 0;

  if (motorRecovery.available && motorRecovery.displayValue !== null) {
    clinicalAvailableCount += 1;
    clinicalTotal += motorRecovery.displayValue;
  }
  if (barthelRecovery.available && barthelRecovery.displayValue !== null) {
    clinicalAvailableCount += 1;
    clinicalTotal += barthelRecovery.displayValue;
  }

  let balanceRaw: number | null = null;
  if (bergRecovery.available && bergRecovery.rawValue !== null) {
    balanceRaw = bergRecovery.rawValue;
  }
  if (mobilityRecovery.available && mobilityRecovery.rawValue !== null) {
    balanceRaw = balanceRaw === null ? mobilityRecovery.rawValue : (balanceRaw + mobilityRecovery.rawValue) / 2;
  }
  const balanceDisplay = balanceRaw === null ? null : clamp(balanceRaw, 0, 100);
  if (balanceDisplay !== null) {
    clinicalAvailableCount += 1;
    clinicalTotal += balanceDisplay;
  }

  if (cognitiveRecovery.available && cognitiveRecovery.displayValue !== null) {
    clinicalAvailableCount += 1;
    clinicalTotal += cognitiveRecovery.displayValue;
  }

  const clinicalScore = clinicalAvailableCount === 0 ? null : clinicalTotal / clinicalAvailableCount;
  const stability = dailyStabilityScore(sortedLogs, nowMs);
  const adherence = rehabAdherenceScore(input.sessions, input.rehabPlans, nowMs);

  let componentCount = 0;
  let weightTotal = 0;
  if (clinicalScore !== null) {
    componentCount += 1;
    weightTotal += 60;
  }
  if (stability.score !== null) {
    componentCount += 1;
    weightTotal += 25;
  }
  if (adherence.score !== null) {
    componentCount += 1;
    weightTotal += 15;
  }

  const partialData = componentCount < 3;
  const overallRecoveryIndex =
    weightTotal > 0
      ? ((clinicalScore ?? 0) * (clinicalScore === null ? 0 : 60) +
          (stability.score ?? 0) * (stability.score === null ? 0 : 25) +
          (adherence.score ?? 0) * (adherence.score === null ? 0 : 15)) /
        weightTotal
      : null;

  let trend: RecoveryTrend = 'steady';
  if (
    input.previousIndex?.overallRecoveryIndex !== null &&
    input.previousIndex?.overallRecoveryIndex !== undefined &&
    overallRecoveryIndex !== null
  ) {
    const diff = overallRecoveryIndex - input.previousIndex.overallRecoveryIndex;
    if (diff >= 2) trend = 'improving';
    else if (diff <= -2) trend = 'declining';
  }

  const summaryParts: string[] = [];
  if (componentCount === 0) {
    summaryParts.push('Not enough data yet');
  } else {
    if (partialData) summaryParts.push('Based on partial data.');
    if (clinicalScore !== null) {
      summaryParts.push(`Clinical assessment recovery: ${Math.round(clinicalScore)}%.`);
    }
    if (stability.score !== null) {
      summaryParts.push(`7-day functional/symptom stability: ${Math.round(stability.score)}%.`);
    }
    if (adherence.score !== null) {
      summaryParts.push(`Rehab adherence: ${Math.round(adherence.score)}%.`);
    }
  }

  let focusDomain: string | null = null;
  let focusScore: number | null = null;
  if (motorCurrent !== null) {
    focusDomain = 'upper-limb motor';
    focusScore = (motorCurrent / 66) * 100;
  }
  if (barthelCurrent !== null) {
    const candidate = barthelCurrent;
    if (focusScore === null || candidate < focusScore) {
      focusDomain = 'daily living';
      focusScore = candidate;
    }
  }
  if (bergCurrent !== null) {
    const candidate = (bergCurrent / 56) * 100;
    if (focusScore === null || candidate < focusScore) {
      focusDomain = 'balance';
      focusScore = candidate;
    }
  }
  if (latestMobility !== null) {
    const candidate = latestMobility * 10;
    if (focusScore === null || candidate < focusScore) {
      focusDomain = 'daily mobility';
      focusScore = candidate;
    }
  }
  if (latestMood !== null) {
    const candidate = latestMood * 10;
    if (focusScore === null || candidate < focusScore) {
      focusDomain = 'mood and focus';
      focusScore = candidate;
    }
  }

  const latestLog = sortedLogs.length > 0 ? sortedLogs[sortedLogs.length - 1] : null;
  const suggestions: string[] = [];
  if (latestLog && (latestLog.pain >= 8 || latestLog.spasticity >= 8)) {
    suggestions.push(
      'Today: use shorter activity blocks and rest. Stop if pain or stiffness worsens, and contact your clinician if symptoms are severe or unusual.',
    );
  } else if (latestLog && latestLog.fatigue >= 8) {
    suggestions.push(
      'Today: plan shorter therapy blocks with rest between them. Do not push through marked fatigue; record how you feel.',
    );
  } else if (adherence.score !== null && adherence.score < 80) {
    suggestions.push(
      'Today: choose one session already prescribed by your clinician, complete it at the planned pace, and record it.',
    );
  } else if (focusScore !== null && focusScore < 75 && focusDomain) {
    suggestions.push(
      `Focus area today: ${focusDomain} (${Math.round(focusScore)}/100 on the latest recorded score).`,
    );
    if (focusDomain === 'upper-limb motor') {
      suggestions.push(
        'Practice only the upper-limb movements in your prescribed plan, with comfortable supported repetitions.',
      );
    } else if (focusDomain === 'daily living') {
      suggestions.push(
        'Practice one self-care task from your care plan using the recommended aids; ask for help with transfers if needed.',
      );
    } else if (focusDomain === 'balance') {
      suggestions.push(
        'Practice only therapist-prescribed balance tasks with stable support and supervision; avoid unsupported standing.',
      );
    } else if (focusDomain === 'daily mobility') {
      suggestions.push(
        'Follow your prescribed mobility plan with the recommended support, and record what felt difficult.',
      );
    } else {
      suggestions.push(
        'Try a short, familiar focus activity with breaks, and record any concentration or mood changes.',
      );
    }
  } else {
    suggestions.push(
      'Today: continue the routine prescribed by your clinician, take breaks as needed, and log your daily symptoms and activity.',
    );
  }

  const record: RecoveryIndexRecord = {
    patientId: input.patientId,
    overallRecoveryIndex,
    domainScores: {
      motor: {
        ...motorRecovery,
        baseline: motorBaseline,
        current: motorCurrent,
        max: 66,
      },
      balance_mobility: {
        available: balanceDisplay !== null,
        rawValue: balanceRaw,
        displayValue: balanceDisplay,
        berg: bergRecovery,
        daily_mobility: mobilityRecovery,
      },
      daily_living: {
        ...barthelRecovery,
        baseline: barthelBaseline,
        current: barthelCurrent,
        max: 100,
      },
      cognitive_focus: {
        ...cognitiveRecovery,
        baseline: firstMood,
        current: latestMood,
        max: 10,
      },
    },
    componentScores: {
      clinicalAssessments: clinicalScore,
      dailyStability: stability.score,
      rehabAdherence: adherence.score,
    },
    normalizedWeights: {
      clinicalAssessments: clinicalScore !== null && weightTotal > 0 ? (60 / weightTotal) * 100 : 0,
      dailyStability: stability.score !== null && weightTotal > 0 ? (25 / weightTotal) * 100 : 0,
      rehabAdherence: adherence.score !== null && weightTotal > 0 ? (15 / weightTotal) * 100 : 0,
    },
    partialData,
    trend,
    ruleSummary: summaryParts.join(' '),
    suggestions,
    lastUpdated: nowIso,
  };

  // Evaluate alerts without duplicating existing sourceKeys
  const existingKeys = new Set(input.existingAlerts.map((a) => a.sourceKey));
  const newAlerts: CareAlert[] = [];
  const maybeAddAlert = (
    type: CareAlert['type'],
    severity: CareAlert['severity'],
    message: string,
    sourceKey: string,
  ) => {
    if (existingKeys.has(sourceKey)) return;
    existingKeys.add(sourceKey);
    newAlerts.push({
      id: `alert_${crypto.randomUUID().slice(0, 8)}`,
      patientId: input.patientId,
      type,
      severity,
      message,
      acknowledged: false,
      acknowledgedAt: null,
      createdAt: nowIso,
      sourceKey,
    });
  };

  // 1. Recovery drop >= 5
  if (
    input.previousIndex?.overallRecoveryIndex !== null &&
    input.previousIndex?.overallRecoveryIndex !== undefined &&
    overallRecoveryIndex !== null
  ) {
    const drop = input.previousIndex.overallRecoveryIndex - overallRecoveryIndex;
    if (drop >= 5) {
      maybeAddAlert(
        'recovery_index_drop',
        'high',
        `Recovery Index dropped ${drop.toFixed(1)} points (${input.previousIndex.overallRecoveryIndex.toFixed(1)} to ${overallRecoveryIndex.toFixed(1)}), meeting the 5-point threshold.`,
        `recovery_drop:${input.patientId}:${nowIso.slice(0, 10)}`,
      );
    }
  }

  // 2. Assessment drop >= MCID
  const scaleConfig: Array<{ scale: ClinicalAssessment['scale']; label: string; mcid: number }> = [
    { scale: 'barthel', label: 'Barthel', mcid: 10 },
    { scale: 'berg', label: 'Berg', mcid: 5 },
    { scale: 'fma_ue', label: 'FMA-UE', mcid: 5 },
  ];
  for (const cfg of scaleConfig) {
    const list = byScale(cfg.scale);
    if (list.length >= 2) {
      const prev = list[list.length - 2];
      const latest = list[list.length - 1];
      const drop = prev.totalScore - latest.totalScore;
      if (drop >= cfg.mcid) {
        maybeAddAlert(
          'assessment_score_drop',
          'high',
          `${cfg.label} dropped ${drop} points (${prev.totalScore} to ${latest.totalScore}), meeting the ${cfg.mcid}-point MCID drop threshold.`,
          `assessment_drop:${input.patientId}:${cfg.scale}:${latest.totalScore}`,
        );
      }
    }
  }

  // 3. Pain / spasticity red flags on latest daily log
  if (latestLog) {
    if (latestLog.pain >= 8) {
      maybeAddAlert(
        'pain_red_flag',
        'high',
        `Pain was ${latestLog.pain}/10 on ${latestLog.logDate}. Contact the care team if pain is new or worsening.`,
        `pain:${input.patientId}:${latestLog.logDate}`,
      );
    }
    if (latestLog.spasticity >= 8) {
      maybeAddAlert(
        'spasticity_red_flag',
        'high',
        `Spasticity/stiffness was ${latestLog.spasticity}/10 on ${latestLog.logDate}. Follow the therapist-approved plan and report worsening symptoms.`,
        `spasticity:${input.patientId}:${latestLog.logDate}`,
      );
    }
  }

  return { index: record, newAlerts };
}
