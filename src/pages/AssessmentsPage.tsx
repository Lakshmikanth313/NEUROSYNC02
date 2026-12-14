import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Save,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { CLINICAL_SCALES, calculateScaleTotal } from '../data/clinicalScales';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import { assertRpcSuccess, formatHumanError, refreshRecoveryIndex, requireSupabase } from '../lib/supabase';
import type { ClinicalAssessmentRow, ScaleKey } from '../types/database';

const DRAFT_PREFIX = 'ns_supabase_assessment_draft_';

function readDraft(patientId: string, scale: ScaleKey): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${patientId}_${scale}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeDraft(patientId: string, scale: ScaleKey, scores: Record<string, number>): void {
  try {
    window.localStorage.setItem(`${DRAFT_PREFIX}${patientId}_${scale}`, JSON.stringify(scores));
  } catch {
    // Ignore storage quota issues
  }
}

function removeDraft(patientId: string, scale: ScaleKey): void {
  window.localStorage.removeItem(`${DRAFT_PREFIX}${patientId}_${scale}`);
}

export const AssessmentsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { assessmentsQuery } = usePatientDashboardQueries(user?.id);

  const [activeScale, setActiveScale] = useState<ScaleKey | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [itemScores, setItemScores] = useState<Record<string, number>>({});
  const [performedBy, setPerformedBy] = useState<'self' | 'therapist'>('self');
  const [draftSaved, setDraftSaved] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverResult, setServerResult] = useState<ClinicalAssessmentRow | null>(null);

  const validatedAssessments = useMemo(
    () => (assessmentsQuery.data ?? []).filter((a) => a.server_validated),
    [assessmentsQuery.data],
  );

  const openWizard = (scale: ScaleKey) => {
    if (!user) return;
    const def = CLINICAL_SCALES[scale];
    const draft = readDraft(user.id, scale);
    const initial: Record<string, number> = {};
    def.items.forEach((item) => {
      initial[item.id] =
        typeof draft[item.id] === 'number' ? draft[item.id] : item.options[0].score;
    });
    setItemScores(initial);
    setPerformedBy('self');
    setStepIdx(0);
    setDraftSaved(Object.keys(draft).length > 0);
    setSubmitError(null);
    setActiveScale(scale);
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!user || !activeScale) throw new Error('Missing assessment context.');
      const def = CLINICAL_SCALES[activeScale];
      const client = requireSupabase();

      const existingForScale = validatedAssessments.filter((a) => a.scale === activeScale);
      const assessmentType: 'baseline' | 'follow_up' =
        existingForScale.length > 0 ? 'follow_up' : 'baseline';
      const clientTotal = calculateScaleTotal(def, itemScores);

      const { data: inserted, error: insertError } = await client
        .from('clinical_assessments')
        .insert({
          patient_id: user.id,
          scale: activeScale,
          type: assessmentType,
          total_score: clientTotal,
          item_scores: itemScores,
          performed_by: performedBy,
          assessed_at: new Date().toISOString(),
        })
        .select(
          'id, patient_id, scale, type, total_score, item_scores, performed_by, assessed_at, server_validated, validation_error, server_validated_at, mcid_reached, mcid_reached_at, created_at, updated_at',
        )
        .single();

      if (insertError) {
        throw new Error(formatHumanError(insertError));
      }

      let finalRow = inserted as ClinicalAssessmentRow;
      if (!finalRow.server_validated) {
        const { data: validationResult, error: valRpcErr } = await client.rpc('validate_clinical_assessment', {
          assessment_uuid: finalRow.id,
        });
        assertRpcSuccess(validationResult, valRpcErr);
        const { data: refreshed, error: refreshErr } = await client
          .from('clinical_assessments')
          .select(
            'id, patient_id, scale, type, total_score, item_scores, performed_by, assessed_at, server_validated, validation_error, server_validated_at, mcid_reached, mcid_reached_at, created_at, updated_at',
          )
          .eq('id', finalRow.id)
          .single();
        if (refreshErr) throw new Error(formatHumanError(refreshErr));
        finalRow = refreshed as ClinicalAssessmentRow;
      }

      if (!finalRow.server_validated && finalRow.validation_error) {
        throw new Error(finalRow.validation_error);
      }

      const recoveryWarning = await refreshRecoveryIndex(client, user.id);
      removeDraft(user.id, activeScale);
      return { row: finalRow, recoveryWarning };
    },
    onSuccess: ({ row, recoveryWarning }) => {
      setServerResult(row);
      setActiveScale(null);
      setSubmitError(recoveryWarning);
      void queryClient.invalidateQueries({
        queryKey: ['patient', user?.id, 'clinical_assessments'],
      });
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'recovery_index'] });
      void queryClient.invalidateQueries({
        queryKey: ['patient', user?.id, 'recovery_index_history'],
      });
    },
    onError: (err) => {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit assessment.');
    },
  });

  const activeDef = activeScale ? CLINICAL_SCALES[activeScale] : null;
  const activeItem = activeDef ? activeDef.items[stepIdx] : null;

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EDF5]">Clinical Assessments</h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            Standardized scales validated by the database server. Clinical tests should be supervised by a qualified clinician.
          </p>
        </div>

        {assessmentsQuery.error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 p-4 text-xs text-[#FF8A8A]"
          >
            {assessmentsQuery.error instanceof Error
              ? assessmentsQuery.error.message
              : 'Unable to load assessments.'}
          </div>
        )}

        {serverResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 p-4 text-sm text-[#00E676]">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                Server validated <strong>{CLINICAL_SCALES[serverResult.scale].title}</strong>:{' '}
                <strong className="font-mono">
                  {serverResult.total_score}/{CLINICAL_SCALES[serverResult.scale].maxScore}
                </strong>
                {serverResult.mcid_reached ? ' · MCID threshold reached!' : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setServerResult(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(Object.keys(CLINICAL_SCALES) as ScaleKey[]).map((key) => {
            const def = CLINICAL_SCALES[key];
            const rows = validatedAssessments.filter((a) => a.scale === key);
            const baseline = rows.find((a) => a.type === 'baseline') ?? rows[0];
            const latest = rows[rows.length - 1];
            const change =
              baseline && latest ? latest.total_score - baseline.total_score : null;
            const mcidReached = rows.some((a) => a.mcid_reached);

            return (
              <div key={key} className="ns-card p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-[#B0BDCE]">
                    <span>{def.items.length} items</span>
                    <span className="font-mono">MCID +{def.mcid}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-[#E8EDF5]">{def.title}</h2>
                  <p className="mt-1 text-xs text-[#B0BDCE]">{def.description}</p>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-3">
                    <div>
                      <p className="text-[11px] text-[#B0BDCE]">Baseline</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-[#E8EDF5]">
                        {baseline ? `${baseline.total_score}/${def.maxScore}` : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#B0BDCE]">Latest</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-[#00BFA5]">
                        {latest ? `${latest.total_score}/${def.maxScore}` : '—'}
                      </p>
                    </div>
                  </div>

                  {change !== null && (
                    <p
                      className={`mt-2.5 text-xs font-semibold ${
                        change >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'
                      }`}
                    >
                      Change from baseline: {change >= 0 ? `+${change}` : change} pts
                    </p>
                  )}

                  {mcidReached && (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#00E676]">
                      <Award className="h-4 w-4" />
                      MCID Reached
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openWizard(key)}
                  className="ns-btn-primary ns-touch-target w-full"
                >
                  <ClipboardList className="h-4 w-4" />
                  {baseline ? 'Start Follow-Up Test' : 'Start Baseline Test'}
                </button>
              </div>
            );
          })}
        </div>

        {/* History table */}
        <div className="ns-card overflow-hidden">
          <div className="border-b border-[#2A354D] px-5 py-3.5">
            <h2 className="text-base font-semibold text-[#E8EDF5]">Assessment History</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2A354D] bg-[#111827] text-xs uppercase text-[#B0BDCE]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Scale</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Performed By</th>
                  <th className="px-4 py-3">Server Score</th>
                  <th className="px-4 py-3">MCID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A354D]">
                {validatedAssessments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#B0BDCE]">
                      No validated clinical assessments submitted yet.
                    </td>
                  </tr>
                ) : (
                  [...validatedAssessments].reverse().map((row) => (
                    <tr key={row.id} className="hover:bg-[#222D45]/40">
                      <td className="px-4 py-3 font-mono text-xs text-[#E8EDF5]">
                        {row.assessed_at.slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#E8EDF5]">
                        {CLINICAL_SCALES[row.scale]?.title ?? row.scale}
                      </td>
                      <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                        {row.type.replace('_', '-')}
                      </td>
                      <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                        {row.performed_by}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#00BFA5]">
                        {row.total_score} / {CLINICAL_SCALES[row.scale]?.maxScore ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {row.mcid_reached ? (
                          <span className="font-semibold text-[#00E676]">Reached</span>
                        ) : (
                          <span className="text-[#B0BDCE]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Item-by-Item Wizard Modal */}
      {activeScale && activeDef && activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wizard-title"
        >
          <div className="w-full max-w-2xl ns-card p-6 space-y-5 my-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-[#00BFA5]">
                  Item {stepIdx + 1} of {activeDef.items.length}
                </p>
                <h3 id="wizard-title" className="mt-1 text-lg font-bold text-[#E8EDF5]">
                  {activeDef.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveScale(null)}
                aria-label="Close assessment wizard"
                className="ns-touch-target flex items-center justify-center text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#111827]">
              <div
                className="h-full rounded-full bg-[#00BFA5] transition-all"
                style={{ width: `${Math.round(((stepIdx + 1) / activeDef.items.length) * 100)}%` }}
              />
            </div>

            <div className="rounded-xl border border-[#FFAB00]/30 bg-[#111827] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#B0BDCE]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFAB00]" />
              <span>
                Clinical scales should be administered or supervised by a qualified clinician.
              </span>
            </div>

            {stepIdx === 0 && (
              <div className="flex items-center justify-between rounded-xl border border-[#2A354D] bg-[#111827] px-4 py-2.5 text-xs">
                <span className="text-[#B0BDCE]">Performed by</span>
                <div className="flex gap-2">
                  {(['self', 'therapist'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPerformedBy(p)}
                      className={`rounded-lg px-3 py-1.5 capitalize cursor-pointer ${
                        performedBy === p
                          ? 'bg-[#00BFA5] font-semibold text-[#06211D]'
                          : 'text-[#B0BDCE]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-4 space-y-3">
              <div>
                <p className="text-base font-semibold text-[#E8EDF5]">{activeItem.title}</p>
                <p className="mt-1 text-xs text-[#B0BDCE]">{activeItem.instruction}</p>
              </div>
              <div className="space-y-2">
                {activeItem.options.map((opt) => {
                  const selected = itemScores[activeItem.id] === opt.score;
                  return (
                    <button
                      key={`${activeItem.id}_${opt.score}`}
                      type="button"
                      onClick={() => {
                        setItemScores((prev) => ({ ...prev, [activeItem.id]: opt.score }));
                        setDraftSaved(false);
                      }}
                      className={`ns-touch-target flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm cursor-pointer ${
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

            {draftSaved && <p className="text-xs text-[#00BFA5]">Draft saved in your browser.</p>}

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-3.5 py-2.5 text-xs text-[#FF8A8A]"
              >
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={stepIdx === 0}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="ns-btn-secondary ns-touch-target px-3 py-2 text-xs"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (user) {
                      writeDraft(user.id, activeScale, itemScores);
                      setDraftSaved(true);
                    }
                  }}
                  className="ns-btn-secondary ns-touch-target px-3 py-2 text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-[#B0BDCE]">
                  Preview: {calculateScaleTotal(activeDef, itemScores)}/{activeDef.maxScore}
                </span>
                {stepIdx < activeDef.items.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => i + 1)}
                    className="ns-btn-primary ns-touch-target px-4 py-2 text-xs"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitMutation.isPending}
                    onClick={() => submitMutation.mutate()}
                    className="ns-btn-primary ns-touch-target px-4 py-2 text-xs"
                  >
                    {submitMutation.isPending ? 'Validating...' : 'Submit Assessment'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
