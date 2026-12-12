import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Heart, PhoneCall, ShieldAlert, X } from 'lucide-react';
import { PatientProfile, VitalsTelemetry } from '../types';

interface SosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTrigger: () => Promise<void>;
  patient: PatientProfile;
  vitals: VitalsTelemetry | null;
}

export const SosModal: React.FC<SosModalProps> = ({
  isOpen,
  onClose,
  onTrigger,
  patient,
  vitals
}) => {
  const [isSending, setIsSending] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsSending(false);
      setIsLogged(false);
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const logEmergency = async () => {
    setIsSending(true);
    setError(null);
    try {
      await onTrigger();
      setIsLogged(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save the emergency alert.');
    } finally {
      setIsSending(false);
    }
  };

  const emergencyPhone = patient.emergencyContact.replace(/[^\d+]/g, '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg glass-card p-6 border-2 border-rose-500/80 shadow-2xl shadow-rose-500/20 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500 flex items-center justify-center">
              <ShieldAlert className="w-7 h-7 text-rose-400" />
            </div>
            <div>
              <h2 className="font-black text-xl text-white tracking-tight">REQUEST EMERGENCY HELP</h2>
              <p className="text-xs text-rose-300 font-medium">This app does not contact emergency services.</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close emergency help" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLogged ? (
          <div className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/50 text-center space-y-3">
            <Check className="w-8 h-8 text-emerald-400 mx-auto" />
            <h3 className="font-extrabold text-emerald-300 text-sm">Alert saved to your care record</h3>
            <p className="text-xs text-slate-300">No emergency services or contacts have been called.</p>
          </div>
        ) : (
          <div className="p-5 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-3">
            <div className="flex items-start gap-3 text-sm text-slate-200">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
              <p>If you are in immediate danger, call your local emergency number now. Saving an alert here does not dispatch help.</p>
            </div>
            <button
              onClick={() => void logEmergency()}
              disabled={isSending}
              className="btn-sos text-xs py-2 px-6 mx-auto disabled:opacity-50"
            >
              <ShieldAlert className="w-4 h-4" />
              {isSending ? 'SAVING ALERT...' : 'SAVE ALERT TO CARE RECORD'}
            </button>
            {error && <p role="alert" className="text-xs text-rose-300 text-center">{error}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-400 text-[10px]">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              Latest recorded heart rate
            </div>
            <div className="font-bold text-slate-100 text-sm">{vitals ? `${vitals.heartRate} BPM` : 'No readings saved'}</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-400 text-[10px]">
              <PhoneCall className="w-3.5 h-3.5 text-cyan-400" />
              Emergency contact
            </div>
            {patient.emergencyContact && emergencyPhone ? (
              <a className="font-bold text-cyan-300 text-xs inline-flex items-center gap-1" href={`tel:${emergencyPhone}`}>
                <PhoneCall className="w-3 h-3" /> {patient.emergencyContact}
              </a>
            ) : (
              <div className="font-bold text-slate-400 text-xs">No contact on file</div>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 text-xs">
          <button onClick={onClose} className="btn-secondary py-2 px-4 text-xs">Close</button>
        </div>
      </div>
    </div>
  );
};
