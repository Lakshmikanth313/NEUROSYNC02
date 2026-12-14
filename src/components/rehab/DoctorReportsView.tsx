import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  Printer,
  Upload,
  X,
} from 'lucide-react';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { DoctorReport, DoctorReportExtractedValues } from '../../types/neurosync';
import { LineSeriesChart } from '../charts/SimpleCharts';

interface DoctorReportsViewProps {
  patientId: string;
  onBack: () => void;
}

export const DoctorReportsView: React.FC<DoctorReportsViewProps> = ({ patientId, onBack }) => {
  const state = useNeuroSyncState();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [doctorName, setDoctorName] = useState('');
  const [reportDate, setReportDate] = useState(todayStr);
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('application/pdf');
  const [fileDataUrl, setFileDataUrl] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState('');

  const [reviewReport, setReviewReport] = useState<DoctorReport | null>(null);
  const [revDoctorName, setRevDoctorName] = useState('');
  const [revReportDate, setRevReportDate] = useState('');
  const [revSystolic, setRevSystolic] = useState('');
  const [revDiastolic, setRevDiastolic] = useState('');
  const [revSugar, setRevSugar] = useState('');
  const [revChol, setRevChol] = useState('');
  const [revNihss, setRevNihss] = useState('');
  const [revMobility, setRevMobility] = useState('');
  const [revMotor, setRevMotor] = useState('');
  const [revMedications, setRevMedications] = useState('');
  const [revDiagnosis, setRevDiagnosis] = useState('');
  const [revNotes, setRevNotes] = useState('');
  const [revError, setRevError] = useState('');

  const reports = useMemo(
    () =>
      state.doctorReports
        .filter((r) => r.patientId === patientId)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate)),
    [state.doctorReports, patientId],
  );

  const verifiedWithBp = useMemo(
    () =>
      [...reports]
        .filter((r) => r.verified && r.extractedValues.systolicBp != null)
        .sort((a, b) => a.reportDate.localeCompare(b.reportDate)),
    [reports],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileType(file.type || 'application/pdf');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    if (!doctorName.trim()) {
      setUploadError('Please enter the physician or neurologist name.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
      setUploadError('Report date must be in YYYY-MM-DD format.');
      return;
    }
    const created = neurosyncStore.uploadDoctorReport({
      patientId,
      fileName: fileName || `clinical-report-${reportDate}.pdf`,
      fileType,
      fileDataUrl,
      doctorName,
      reportDate,
    });
    setDoctorName('');
    setFileName('');
    setFileDataUrl(undefined);
    openReview(created);
  };

  const openReview = (rep: DoctorReport) => {
    setReviewReport(rep);
    setRevDoctorName(rep.doctorName);
    setRevReportDate(rep.reportDate);
    const v = rep.extractedValues;
    setRevSystolic(v.systolicBp != null ? String(v.systolicBp) : '');
    setRevDiastolic(v.diastolicBp != null ? String(v.diastolicBp) : '');
    setRevSugar(v.bloodSugarMgDl != null ? String(v.bloodSugarMgDl) : '');
    setRevChol(v.cholesterolMgDl != null ? String(v.cholesterolMgDl) : '');
    setRevNihss(v.nihssScore != null ? String(v.nihssScore) : '');
    setRevMobility(v.mobilityScore != null ? String(v.mobilityScore) : '');
    setRevMotor(v.motorScore != null ? String(v.motorScore) : '');
    setRevMedications(v.medications ?? '');
    setRevDiagnosis(v.diagnosis ?? '');
    setRevNotes(v.doctorNotes ?? '');
    setRevError('');
  };

  const handleSaveReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewReport) return;
    setRevError('');

    if (!revDoctorName.trim()) {
      setRevError('Doctor name is required.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(revReportDate)) {
      setRevError('Report date must be YYYY-MM-DD.');
      return;
    }

    const parseRange = (raw: string, label: string, min: number, max: number): number | undefined => {
      if (!raw.trim()) return undefined;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < min || num > max) {
        throw new Error(`${label} must be between ${min} and ${max}.`);
      }
      return num;
    };

    try {
      const extracted: DoctorReportExtractedValues = {
        systolicBp: parseRange(revSystolic, 'Systolic BP', 50, 260),
        diastolicBp: parseRange(revDiastolic, 'Diastolic BP', 30, 160),
        bloodSugarMgDl: parseRange(revSugar, 'Blood Sugar (mg/dL)', 20, 600),
        cholesterolMgDl: parseRange(revChol, 'Cholesterol (mg/dL)', 50, 1000),
        nihssScore: parseRange(revNihss, 'NIHSS Score', 0, 42),
        mobilityScore: parseRange(revMobility, 'Mobility Score', 0, 100),
        motorScore: parseRange(revMotor, 'Motor Score', 0, 100),
        medications: revMedications.trim() || undefined,
        diagnosis: revDiagnosis.trim() || undefined,
        doctorNotes: revNotes.trim() || undefined,
      };
      neurosyncStore.updateDoctorReport(
        reviewReport.id,
        revDoctorName,
        revReportDate,
        extracted,
      );
      setReviewReport(null);
    } catch (err) {
      setRevError(err instanceof Error ? err.message : 'Check clinical input ranges.');
    }
  };

  const patient = state.users.find((u) => u.id === patientId);
  const recovery = state.recoveryIndices.find((r) => r.patientId === patientId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-1.5 text-sm font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div>
            <h1 className="text-xl font-bold text-[#E8EDF5]">Doctor Reports &amp; Clinical Vitals</h1>
            <p className="text-xs text-[#B0BDCE]">
              Store neurology discharge summaries, review vitals, and print clinical PDF briefs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 rounded-lg border border-[#2A354D] bg-[#1A2235] px-4 py-2 text-sm font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
        >
          <Printer className="h-4 w-4 text-[#00BFA5]" />
          Print / Export PDF Summary
        </button>
      </div>

      {/* Printable Header Summary */}
      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#B0BDCE]">Patient Clinical Dossier</p>
            <h2 className="mt-1 text-lg font-semibold text-[#E8EDF5]">
              {patient?.fullName ?? 'Patient'} · Recovery Index{' '}
              <span className="font-mono text-[#00BFA5]">
                {recovery?.overallRecoveryIndex ?? '—'}/100
              </span>
            </h2>
          </div>
          <p className="text-xs text-[#B0BDCE]">
            {reports.filter((r) => r.verified).length} verified report(s) on file
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Upload Form */}
        <form
          onSubmit={handleUploadSubmit}
          className="no-print lg:col-span-5 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#00BFA5]" />
            <h2 className="text-base font-semibold text-[#E8EDF5]">Add Clinical Report</h2>
          </div>

          <div>
            <label className="block text-xs text-[#B0BDCE]" htmlFor="doc-name">
              Doctor / Specialist Name
            </label>
            <input
              id="doc-name"
              type="text"
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              placeholder="e.g. Dr. Vikram Nair (Neurology)"
              className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#B0BDCE]" htmlFor="doc-date">
              Report Date
            </label>
            <input
              id="doc-date"
              type="date"
              max={todayStr}
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#B0BDCE]">Document File (PDF or Image, optional)</label>
            <label className="mt-1.5 flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#2A354D] bg-[#111827] px-4 py-4 text-xs text-[#B0BDCE] hover:border-[#00BFA5] cursor-pointer">
              <FileText className="h-4 w-4 text-[#00BFA5]" />
              <span>{fileName || 'Select discharge summary or lab report'}</span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {uploadError && (
            <p className="rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 px-3 py-2 text-xs text-[#FF5252]">
              {uploadError}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-[#00BFA5] py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
          >
            Save &amp; Review Clinical Values
          </button>
        </form>

        {/* BP Chart + Timeline */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
            <h2 className="mb-3 text-base font-semibold text-[#E8EDF5]">
              Blood Pressure Trend (Verified Reports)
            </h2>
            <LineSeriesChart
              labels={verifiedWithBp.map((r) => r.reportDate.slice(5))}
              series={[
                {
                  id: 'sys',
                  label: 'Systolic BP',
                  color: '#FF5252',
                  values: verifiedWithBp.map((r) => r.extractedValues.systolicBp ?? null),
                },
                {
                  id: 'dia',
                  label: 'Diastolic BP',
                  color: '#0D9CFF',
                  values: verifiedWithBp.map((r) => r.extractedValues.diastolicBp ?? null),
                },
              ]}
              yMin={40}
              yMax={180}
              ySuffix=" mmHg"
              emptyMessage="Verify reports with blood pressure values to see trend."
            />
          </div>

          <div className="space-y-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#B0BDCE]">
                      <span className="font-mono">{rep.reportDate}</span>
                      <span>·</span>
                      <span>{rep.fileName}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-[#E8EDF5]">{rep.doctorName}</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        rep.verified ? 'text-[#00E676]' : 'text-[#FFAB00]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {rep.verified ? 'Verified' : 'Needs Review'}
                    </span>
                    <button
                      type="button"
                      onClick={() => openReview(rep)}
                      className="no-print inline-flex items-center gap-1 rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                    >
                      <ClipboardEdit className="h-3.5 w-3.5 text-[#00BFA5]" />
                      Review / Edit
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-lg border border-[#2A354D] bg-[#111827] p-3 text-xs">
                  <div>
                    <span className="text-[#B0BDCE]">Blood Pressure</span>
                    <p className="mt-0.5 font-mono text-sm text-[#E8EDF5]">
                      {rep.extractedValues.systolicBp != null &&
                      rep.extractedValues.diastolicBp != null
                        ? `${rep.extractedValues.systolicBp}/${rep.extractedValues.diastolicBp}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#B0BDCE]">Blood Sugar</span>
                    <p className="mt-0.5 font-mono text-sm text-[#E8EDF5]">
                      {rep.extractedValues.bloodSugarMgDl != null
                        ? `${rep.extractedValues.bloodSugarMgDl} mg/dL`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#B0BDCE]">NIHSS</span>
                    <p className="mt-0.5 font-mono text-sm text-[#E8EDF5]">
                      {rep.extractedValues.nihssScore ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#B0BDCE]">Cholesterol</span>
                    <p className="mt-0.5 font-mono text-sm text-[#E8EDF5]">
                      {rep.extractedValues.cholesterolMgDl != null
                        ? `${rep.extractedValues.cholesterolMgDl} mg/dL`
                        : '—'}
                    </p>
                  </div>
                </div>

                {rep.extractedValues.diagnosis && (
                  <p className="text-xs text-[#E8EDF5]">
                    <span className="text-[#B0BDCE]">Diagnosis: </span>
                    {rep.extractedValues.diagnosis}
                  </p>
                )}
                {rep.extractedValues.medications && (
                  <p className="text-xs text-[#E8EDF5]">
                    <span className="text-[#B0BDCE]">Medications: </span>
                    {rep.extractedValues.medications}
                  </p>
                )}
                {rep.extractedValues.doctorNotes && (
                  <p className="text-xs text-[#B0BDCE]">{rep.extractedValues.doctorNotes}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Review / Confirm Values Modal */}
      {reviewReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveReview}
            className="w-full max-w-2xl rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4 my-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#E8EDF5]">Verify Clinical Report Values</h3>
                <p className="text-xs text-[#B0BDCE]">{reviewReport.fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewReport(null)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-[#B0BDCE]">Doctor Name</label>
                <input
                  type="text"
                  value={revDoctorName}
                  onChange={(e) => setRevDoctorName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Report Date</label>
                <input
                  type="date"
                  value={revReportDate}
                  onChange={(e) => setRevReportDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Systolic BP (50–260)</label>
                <input
                  type="number"
                  value={revSystolic}
                  onChange={(e) => setRevSystolic(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Diastolic BP (30–160)</label>
                <input
                  type="number"
                  value={revDiastolic}
                  onChange={(e) => setRevDiastolic(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Blood Sugar mg/dL (20–600)</label>
                <input
                  type="number"
                  value={revSugar}
                  onChange={(e) => setRevSugar(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Cholesterol mg/dL (50–1000)</label>
                <input
                  type="number"
                  value={revChol}
                  onChange={(e) => setRevChol(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">NIHSS Score (0–42)</label>
                <input
                  type="number"
                  value={revNihss}
                  onChange={(e) => setRevNihss(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-[#B0BDCE]">Mobility (0–100)</label>
                  <input
                    type="number"
                    value={revMobility}
                    onChange={(e) => setRevMobility(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#B0BDCE]">Motor (0–100)</label>
                  <input
                    type="number"
                    value={revMotor}
                    onChange={(e) => setRevMotor(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#B0BDCE]">Diagnosis Summary</label>
              <input
                type="text"
                value={revDiagnosis}
                onChange={(e) => setRevDiagnosis(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#B0BDCE]">Medications</label>
              <input
                type="text"
                value={revMedications}
                onChange={(e) => setRevMedications(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#B0BDCE]">Physician Notes</label>
              <textarea
                rows={2}
                value={revNotes}
                onChange={(e) => setRevNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
              />
            </div>

            {revError && (
              <p className="rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 px-3 py-2 text-xs text-[#FF5252]">
                {revError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewReport(null)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
              >
                Confirm &amp; Verify Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
