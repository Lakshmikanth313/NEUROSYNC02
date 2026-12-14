import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Plus, Printer } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { CLINICAL_SCALES } from '../data/clinicalScales';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import { formatHumanError, requireSupabase } from '../lib/supabase';
import type { DoctorReportRow } from '../types/database';

export const DoctorReportsPage: React.FC = () => {
  const { user, profile, patientProfile } = useAuth();
  const queryClient = useQueryClient();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { recoveryQuery, assessmentsQuery } = usePatientDashboardQueries(user?.id);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [doctorName, setDoctorName] = useState('');
  const [reportDate, setReportDate] = useState(todayStr);
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [bloodSugar, setBloodSugar] = useState('');
  const [nihss, setNihss] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [medications, setMedications] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['patient', user?.id, 'doctor_reports'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('doctor_reports')
        .select(
          'id, patient_id, storage_path, file_type, doctor_name, report_date, extracted_values, verified, extraction_status, extraction_error, created_at, updated_at',
        )
        .eq('patient_id', user!.id)
        .order('report_date', { ascending: false });
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as DoctorReportRow[];
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required.');
      if (!doctorName.trim()) throw new Error('Doctor name is required.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) throw new Error('Use YYYY-MM-DD report date.');

      const extracted: Record<string, unknown> = {};
      if (systolic.trim()) extracted.systolic_bp = Number(systolic);
      if (diastolic.trim()) extracted.diastolic_bp = Number(diastolic);
      if (bloodSugar.trim()) extracted.blood_sugar_mg_dl = Number(bloodSugar);
      if (nihss.trim()) extracted.nihss_score = Number(nihss);
      if (diagnosis.trim()) extracted.diagnosis = diagnosis.trim();
      if (medications.trim()) extracted.medications = medications.trim();
      if (notes.trim()) extracted.doctor_notes = notes.trim();

      const client = requireSupabase();
      const { error } = await client.from('doctor_reports').insert({
        patient_id: user.id,
        doctor_name: doctorName.trim(),
        report_date: reportDate,
        file_type: 'manual_entry',
        extracted_values: extracted,
        verified: true,
        extraction_status: 'verified',
      });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      setDoctorName('');
      setSystolic('');
      setDiastolic('');
      setBloodSugar('');
      setNihss('');
      setDiagnosis('');
      setMedications('');
      setNotes('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'doctor_reports'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save doctor report.');
    },
  });

  const recovery = recoveryQuery.data;
  const validatedAssessments = (assessmentsQuery.data ?? []).filter((a) => a.server_validated);
  const reports = reportsQuery.data ?? [];

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/rehab" className="ns-btn-secondary ns-touch-target px-3 py-2 text-xs">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-[#E8EDF5]">Doctor Reports &amp; Summary</h1>
              <p className="text-xs text-[#B0BDCE]">
                Clinical summary generated from live Supabase records
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="ns-btn-primary ns-touch-target text-xs"
          >
            <Printer className="h-4 w-4" />
            Download PDF
          </button>
        </div>

        {/* Printable Summary Section */}
        <div className="ns-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A354D] pb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#B0BDCE]">
                NeuroSync Clinical Summary
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#E8EDF5]">
                {profile?.full_name ?? 'Patient'}
              </h2>
              <p className="text-xs text-[#B0BDCE]">
                {patientProfile?.stroke_date
                  ? `Stroke date: ${patientProfile.stroke_date} · Affected side: ${patientProfile.affected_side ?? '—'} · Type: ${patientProfile.stroke_type ?? '—'}`
                  : 'Patient profile incomplete'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#B0BDCE]">Recovery Index</p>
              <p className="font-mono text-3xl font-bold text-[#00BFA5]">
                {recovery?.overall_recovery_index != null
                  ? `${Math.round(Number(recovery.overall_recovery_index))}/100`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['barthel', 'berg', 'fma_ue'] as const).map((scaleKey) => {
              const rows = validatedAssessments.filter((a) => a.scale === scaleKey);
              const latest = rows[rows.length - 1];
              const def = CLINICAL_SCALES[scaleKey];
              return (
                <div
                  key={scaleKey}
                  className="rounded-xl border border-[#2A354D] bg-[#111827] p-3 text-xs"
                >
                  <p className="text-[#B0BDCE]">{def.title}</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#E8EDF5]">
                    {latest ? `${latest.total_score}/${def.maxScore}` : 'Not assessed'}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[#B0BDCE]">
            Scores are estimates and not a substitute for medical advice.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!addMutation.isPending) addMutation.mutate();
            }}
            className="no-print lg:col-span-5 ns-card p-5 space-y-3 h-fit"
          >
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Add Doctor Report</h2>
            </div>

            <input
              type="text"
              required
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              placeholder="Physician name (e.g. Dr. Nair)"
              className="ns-input ns-touch-target"
            />
            <input
              type="date"
              required
              max={todayStr}
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="ns-input ns-touch-target"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={systolic}
                onChange={(e) => setSystolic(e.target.value)}
                placeholder="Systolic BP"
                className="ns-input ns-touch-target font-mono"
              />
              <input
                type="number"
                value={diastolic}
                onChange={(e) => setDiastolic(e.target.value)}
                placeholder="Diastolic BP"
                className="ns-input ns-touch-target font-mono"
              />
              <input
                type="number"
                value={bloodSugar}
                onChange={(e) => setBloodSugar(e.target.value)}
                placeholder="Blood sugar mg/dL"
                className="ns-input ns-touch-target font-mono"
              />
              <input
                type="number"
                value={nihss}
                onChange={(e) => setNihss(e.target.value)}
                placeholder="NIHSS (0-42)"
                className="ns-input ns-touch-target font-mono"
              />
            </div>
            <input
              type="text"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Diagnosis summary"
              className="ns-input ns-touch-target"
            />
            <input
              type="text"
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="Medications"
              className="ns-input ns-touch-target"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Doctor notes"
              className="ns-input"
            />

            {errorMsg && <p className="text-xs text-[#FF8A8A]">{errorMsg}</p>}

            <button
              type="submit"
              disabled={addMutation.isPending}
              className="ns-btn-primary ns-touch-target w-full text-xs"
            >
              {addMutation.isPending ? 'Saving...' : 'Save Doctor Report'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {reportsQuery.isLoading ? (
              <div className="ns-card p-5 text-sm text-[#B0BDCE]">Loading reports...</div>
            ) : reports.length === 0 ? (
              <div className="ns-card p-6 text-sm text-[#B0BDCE]">
                No doctor reports saved yet.
              </div>
            ) : (
              reports.map((rep) => {
                const ev = (rep.extracted_values ?? {}) as Record<string, unknown>;
                const sys = ev.systolic_bp ?? ev.systolicBp;
                const dia = ev.diastolic_bp ?? ev.diastolicBp;
                const sugar = ev.blood_sugar_mg_dl ?? ev.bloodSugarMgDl;
                const nihssVal = ev.nihss_score ?? ev.nihssScore;

                return (
                  <div key={rep.id} className="ns-card p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs text-[#B0BDCE]">
                          {rep.report_date ?? rep.created_at.slice(0, 10)}
                        </p>
                        <h3 className="text-base font-semibold text-[#E8EDF5]">
                          {rep.doctor_name ?? 'Physician Report'}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          rep.verified ? 'text-[#00E676]' : 'text-[#FFAB00]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {rep.verified ? 'Verified' : rep.extraction_status ?? 'Pending'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#2A354D] bg-[#111827] p-3 text-xs font-mono">
                      <div>
                        <span className="text-[#B0BDCE] block font-sans">BP</span>
                        {sys != null && dia != null ? `${sys}/${dia}` : '—'}
                      </div>
                      <div>
                        <span className="text-[#B0BDCE] block font-sans">Blood Sugar</span>
                        {sugar != null ? `${sugar} mg/dL` : '—'}
                      </div>
                      <div>
                        <span className="text-[#B0BDCE] block font-sans">NIHSS</span>
                        {nihssVal != null ? String(nihssVal) : '—'}
                      </div>
                    </div>

                    {Boolean(ev.diagnosis) && (
                      <p className="text-xs text-[#E8EDF5]">
                        <span className="text-[#B0BDCE]">Diagnosis: </span>
                        {String(ev.diagnosis)}
                      </p>
                    )}
                    {Boolean(ev.medications) && (
                      <p className="text-xs text-[#E8EDF5]">
                        <span className="text-[#B0BDCE]">Medications: </span>
                        {String(ev.medications)}
                      </p>
                    )}
                    {Boolean(ev.doctor_notes ?? ev.doctorNotes) && (
                      <p className="text-xs text-[#B0BDCE]">
                        {String(ev.doctor_notes ?? ev.doctorNotes)}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};
