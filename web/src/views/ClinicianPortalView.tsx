import React, { useState } from 'react';
import type { PatientProfile, DigitalTwinData } from '../types';
import { Users, Search, FileText, Printer, Plus, ChevronRight, Edit3 } from 'lucide-react';

interface ClinicianPortalViewProps {
  patients: PatientProfile[];
  onSelectPatient: (patient: PatientProfile) => void;
  selectedPatient: PatientProfile;
  digitalTwin: DigitalTwinData;
}

export const ClinicianPortalView: React.FC<ClinicianPortalViewProps> = ({
  patients,
  onSelectPatient,
  selectedPatient,
  digitalTwin
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showReportModal, setShowReportModal] = useState<boolean>(false);

  const filteredPatients = patients.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.strokeType.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-emerald-500/20">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-emerald text-[10px] font-mono">CLINICIAN WORKSPACE</span>
            <span className="pulse-dot" />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            NEUROLOGIST & THERAPIST <span className="gradient-text-emerald">PORTAL</span>
          </h2>
          <p className="text-xs text-slate-400">
            Multi-patient digital twin remote monitoring, rehab prescription editor, and clinical report generator
          </p>
        </div>

        <button onClick={() => setShowReportModal(true)} className="btn-primary text-xs py-2 px-4">
          <Printer className="w-4 h-4" />
          Export Clinical PDF Report
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-card p-5 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              PATIENT ROSTER ({patients.length})
            </h3>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search patient name or condition..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredPatients.map((p) => {
              const isSelected = p.id === selectedPatient.id;
              return (
                <div
                  key={p.id}
                  onClick={() => onSelectPatient(p)}
                  className={`p-3.5 rounded-xl cursor-pointer border transition-all duration-200 flex items-center justify-between ${
                    isSelected
                      ? 'bg-slate-900 border-emerald-400 shadow-md shadow-emerald-500/10'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white">{p.name}</span>
                      <span
                        className={
                          p.riskScore > 60 ? 'badge-rose text-[8px]' : p.riskScore > 25 ? 'badge-amber text-[8px]' : 'badge-emerald text-[8px]'
                        }
                      >
                        Risk {p.riskScore}%
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {p.age} yrs • {p.strokeType} ({p.affectedSide})
                    </div>
                  </div>

                  <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-emerald-400' : 'text-slate-600'}`} />
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6 border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-slate-400 font-mono">Patient ID: {selectedPatient.id}</span>
                <h3 className="font-extrabold text-xl text-white">{selectedPatient.name}</h3>
                <p className="text-xs text-slate-400">
                  Assigned Therapist: <strong className="text-slate-200">{selectedPatient.therapistName}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2 font-mono text-xs">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <span className="text-slate-400 block text-[10px]">Motor Score</span>
                  <span className="font-bold text-cyan-400 text-base">{digitalTwin.motorFunctionScore}%</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <span className="text-slate-400 block text-[10px]">Cognitive Score</span>
                  <span className="font-bold text-purple-400 text-base">{digitalTwin.cognitiveFunctionScore}%</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono pt-2 border-t border-slate-800">
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Condition Status</span>
                <span className="font-bold text-emerald-400">{selectedPatient.conditionStatus}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Stroke Onset</span>
                <span className="font-bold text-slate-200">{selectedPatient.strokeDate}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Emergency Contact</span>
                <span className="font-bold text-slate-200">{selectedPatient.emergencyContact}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Last Sync</span>
                <span className="font-bold text-cyan-400">{selectedPatient.lastActive}</span>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-base text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-cyan-400" />
                PRESCRIBED REHABILITATION PLAN EDITOR
              </h4>
              <button className="btn-secondary text-xs py-1.5 px-3">
                <Plus className="w-3.5 h-3.5" />
                Add Drill
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div>
                  <h5 className="font-bold text-white">Right Shoulder Abduction CV Drill</h5>
                  <p className="text-slate-400 text-[11px]">12 Reps Target • Daily 15 Mins</p>
                </div>
                <span className="badge-emerald">Active</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div>
                  <h5 className="font-bold text-white">Vocal Resonance & Articulation Mastery</h5>
                  <p className="text-slate-400 text-[11px]">10 Phrases Practice • Twice Daily</p>
                </div>
                <span className="badge-emerald">Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-2xl glass-card p-6 border border-emerald-500/40 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                CLINICAL EVALUATION REPORT - {selectedPatient.name}
              </h3>
              <button onClick={() => setShowReportModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="p-6 bg-slate-900 rounded-xl space-y-4 text-xs font-mono text-slate-300">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span>NEUROSYNC DIGITAL TWIN CLINICAL SUMMARY REPORT</span>
                <span>DATE: {new Date().toLocaleDateString()}</span>
              </div>

              <div>
                <strong>PATIENT:</strong> {selectedPatient.name} (Age {selectedPatient.age}, {selectedPatient.gender})<br />
                <strong>DIAGNOSIS:</strong> {selectedPatient.strokeType} Stroke ({selectedPatient.severity})<br />
                <strong>MOTOR SCORE:</strong> {digitalTwin.motorFunctionScore}% | <strong>COGNITIVE:</strong> {digitalTwin.cognitiveFunctionScore}%
              </div>

              <div>
                <strong>RECOVERY DATA:</strong> Recorded motor, cognitive, and neuroplasticity values are shown above. This app does not generate a clinical forecast.
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => window.print()} className="btn-primary text-xs py-2 px-5">
                <Printer className="w-4 h-4" />
                Print / Save PDF Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
