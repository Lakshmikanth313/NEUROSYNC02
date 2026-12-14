import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Save,
  X,
} from 'lucide-react';
import { CLINICAL_SCALES, calculateScaleTotal } from '../../data/clinicalScales';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { ScaleKey } from '../../types/neurosync';

interface AssessmentsViewProps {
  patientId: string;
  defaultPerformer?: 'self' | 'therapist';
}

const DRAFT_STORAGE_PREFIX = 'neurosync_assessment_draft_';

function loadDraft(patientId: string, scale: ScaleKey): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${patientId}_${scale}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveDraft(patientId: string, scale: ScaleKey, scores: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${patientId}_${scale}`, JSON.stringify(scores));
  } catch {
    // Ignore storage issues
  }
}

function clearDraft(patientId: string, scale: ScaleKey): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${patientId}_${scale}`);
}

export const AssessmentsView: React.FC<AssessmentsViewProps> = ({
  patientId,
  defaultPerformer = 'self',
}) => {
  const state = useNeuroSyncState();
  const [activeScale, setActiveScale] = useState<ScaleKey | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [itemScores, setItemScores] = useState<Record<string, number>>({});
  const [performedBy, setPerformedBy] = useState<'self' | 'therapist'>(defaultPerformer);
  const [draftNotice, setDraftNotice] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState<{
    scaleTitle: string;
    score: number;
    maxScore: number;
    mcidReached: boolean;
  } | null>(null);

  const patientAssessments = useMemo(
    () =>
      state.assessments
        .filter((a) => a.patientId === patientId && a.serverValidated)
        .sort((a, b) => Date.parse(a.assessedAt) - Date.parse(b.assessedAt)),
    [state.assessments, patientId],
  );

  const openAssessmentWizard = (scale: ScaleKey) => {
    const scaleDef = CLINICAL_SCALES[scale];
    const draft = loadDraft(patientId, scale);
    const defaults: Record<string, number> = {};
    scaleDef.items.forEach((item) => {
      defaults[item.id] = draft[item.id] ?? item.options[0].score;
    });
    setItemScores(defaults);
    setPerformedBy(defaultPerformer);
    setStepIndex(0);
    setDraftNotice(Object.keys(draft).length > 0);
    setActiveScale(scale);
  };

  const activeScaleDef = activeScale ? CLINICAL_SCALES[activeScale] : null;
  const currentItem = activeScaleDef ? activeScaleDef.items[stepIndex] : null;

  const handleSelectOption = (itemId: string, score: number) => {
    setItemScores((prev) => ({ ...prev, [itemId]: score }));
    setDraftNotice(false);
  };

  const handleSaveDraft = () => {
    if (!activeScale) return;
    saveDraft(patientId, activeScale, itemScores);
    setDraftNotice(true);
  };

  const handleSubmit = () => {
    if (!activeScale || !activeScaleDef) return;
    const saved = neurosyncStore.submitClinicalAssessment({
      patientId,
      scale: activeScale,
      itemScores,
      performedBy,
    });
    clearDraft(patientId, activeScale);
    setJustSubmitted({
      scaleTitle: activeScaleDef.title,
      score: saved.totalScore,
      maxScore: activeScaleDef.maxScore,
      mcidReached: saved.mcidReached,
    });
    setActiveScale(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#E8EDF5]">Clinical Assessments</h1>
        <p className="mt-1 text-sm text-[#B0BDCE]">
          Standardized stroke recovery tests compared against your baseline and minimal clinically important difference (MCID).
        </p>
      </div>

      {justSubmitted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 p-4 text-sm text-[#00E676]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              Submitted {justSubmitted.scaleTitle}:{' '}
              <strong className="font-mono">
                {justSubmitted.score}/{justSubmitted.maxScore}
              </strong>
              {justSubmitted.mcidReached
                ? ' — Clinically meaningful improvement reached!'
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setJustSubmitted(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {(Object.keys(CLINICAL_SCALES) as ScaleKey[]).map((key) => {
          const def = CLINICAL_SCALES[key];
          const entries = patientAssessments.filter((a) => a.scale === key);
          const baseline = entries.find((a) => a.type === 'baseline') ?? entries[0];
          const latest = entries[entries.length - 1];
          const delta = baseline && latest ? latest.totalScore - baseline.totalScore : null;
          const mcidMet = entries.some((a) => a.mcidReached);

          return (
            <div
              key={key}
              className="flex flex-col justify-between rounded-xl border border-[#2A354D] bg-[#1A2235] p-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-[#B0BDCE]">
                  <span>{def.items.length} clinical items</span>
                  <span className="font-mono">MCID +{def.mcid} pts</span>
                </div>
                <h2 className="mt-2 text-lg font-semibold text-[#E8EDF5]">{def.title}</h2>
                <p className="mt-1 text-sm text-[#B0BDCE]">{def.description}</p>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#2A354D] bg-[#111827] p-3">
                  <div>
                    <p className="text-[11px] text-[#B0BDCE]">Baseline</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#E8EDF5]">
                      {baseline ? `${baseline.totalScore}/${def.maxScore}` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#B0BDCE]">Latest</p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#00BFA5]">
                      {latest ? `${latest.totalScore}/${def.maxScore}` : '—'}
                    </p>
                  </div>
                </div>

                {delta !== null && (
                  <p
                    className={`mt-3 text-xs font-medium ${
                      delta >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'
                    }`}
                  >
                    Change from baseline: {delta >= 0 ? `+${delta}` : delta} pts
                  </p>
                )}

                {mcidMet && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#00E676]">
                    <Award className="h-4 w-4" />
                    Clinically Meaningful Improvement Reached
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => openAssessmentWizard(key)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#00BFA5] py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] transition-colors cursor-pointer"
              >
                <ClipboardList className="h-4 w-4" />
                {baseline ? 'Start Follow-Up Assessment' : 'Start Baseline Assessment'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Assessment History Table */}
      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] overflow-hidden">
        <div className="border-b border-[#2A354D] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#E8EDF5]">Completed Assessment History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#2A354D] bg-[#111827] text-xs uppercase text-[#B0BDCE]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Scale</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Performer</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">MCID Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A354D]">
              {[...patientAssessments].reverse().map((item) => {
                const def = CLINICAL_SCALES[item.scale];
                return (
                  <tr key={item.id} className="hover:bg-[#222D45]/40">
                    <td className="px-4 py-3 font-mono text-xs text-[#E8EDF5]">
                      {item.assessedAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#E8EDF5]">{def.title}</td>
                    <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                      {item.type.replace('_', '-')}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                      {item.performedBy}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#00BFA5]">
                      {item.totalScore} / {def.maxScore}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.mcidReached ? (
                        <span className="font-medium text-[#00E676]">MCID Reached</span>
                      ) : (
                        <span className="text-[#B0BDCE]">Standard</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assessment Wizard Modal */}
      {activeScale && activeScaleDef && currentItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-5 my-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#00BFA5]">
                  Item {stepIndex + 1} of {activeScaleDef.items.length}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#E8EDF5]">{activeScaleDef.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveScale(null)}
                aria-label="Close assessment wizard"
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#111827]">
              <div
                className="h-full rounded-full bg-[#00BFA5] transition-all"
                style={{
                  width: `${Math.round(((stepIndex + 1) / activeScaleDef.items.length) * 100)}%`,
                }}
              />
            </div>

            {stepIndex === 0 && (
              <div className="flex items-center justify-between rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2.5 text-xs">
                <span className="text-[#B0BDCE]">Assessment administered by</span>
                <div className="flex gap-2">
                  {(['self', 'therapist'] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setPerformedBy(role)}
                      className={`rounded-md px-2.5 py-1 capitalize cursor-pointer ${
                        performedBy === role
                          ? 'bg-[#00BFA5] font-semibold text-[#0A0E1A]'
                          : 'text-[#B0BDCE]'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-4 space-y-3">
              <div>
                <p className="text-base font-semibold text-[#E8EDF5]">{currentItem.title}</p>
                <p className="mt-1 text-xs text-[#B0BDCE]">{currentItem.instruction}</p>
              </div>
              <div className="space-y-2">
                {currentItem.options.map((opt) => {
                  const selected = itemScores[currentItem.id] === opt.score;
                  return (
                    <button
                      key={`${currentItem.id}_${opt.score}_${opt.label}`}
                      type="button"
                      onClick={() => handleSelectOption(currentItem.id, opt.score)}
                      className={`flex w-full items-center justify-between rounded-lg border px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#E8EDF5]'
                          : 'border-[#2A354D] bg-[#1A2235] text-[#B0BDCE] hover:border-[#5DF2D6]/40'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-xs font-semibold text-[#00BFA5]">
                        {opt.score} pts
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {draftNotice && (
              <p className="text-xs text-[#00BFA5]">Draft saved locally in your browser.</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  disabled={stepIndex === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2A354D] px-3 py-2 text-xs font-medium text-[#E8EDF5] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] px-3 py-2 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-[#B0BDCE]">
                  Running Total:{' '}
                  <strong className="text-[#E8EDF5]">
                    {calculateScaleTotal(activeScaleDef, itemScores)}/{activeScaleDef.maxScore}
                  </strong>
                </span>
                {stepIndex < activeScaleDef.items.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                  >
                    Next Item
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                  >
                    Submit Assessment
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
