import React, { useEffect, useState } from 'react';
import type { Appointment } from '../types';
import { apiService } from '../services/api';
import { Calendar, Video, Clock, Plus } from 'lucide-react';

interface AppointmentsViewProps {
  appointments: Appointment[];
  patientId: string;
  patientName: string;
  doctorName: string;
}

export const AppointmentsView: React.FC<AppointmentsViewProps> = ({ appointments, patientId, patientName, doctorName }) => {
  const [aptList, setAptList] = useState<Appointment[]>(appointments);
  const [showBookModal, setShowBookModal] = useState<boolean>(false);
  const [type, setType] = useState<Appointment['type']>('Digital Twin Review');
  const [date, setDate] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [time, setTime] = useState<string>('11:00');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => setAptList(appointments), [appointments]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    setErrorMessage(null);
    try {
      const created = await apiService.createAppointment({
        patientId,
        patientName,
        doctorName,
        date,
        time,
        type,
        status: 'Upcoming'
      });
      setAptList((previous) => [created, ...previous]);
      setShowBookModal(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to book appointment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-rose-500/20">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-rose text-[10px] font-mono">TELEHEALTH CLINIC</span>
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            APPOINTMENTS & <span className="gradient-text">TELE-REHAB CONSULTATIONS</span>
          </h2>
          <p className="text-xs text-slate-400">
            Schedule virtual neurology video reviews & in-person physiotherapy sessions
          </p>
        </div>

        <button onClick={() => setShowBookModal(true)} className="btn-primary text-xs py-2 px-4">
          <Plus className="w-4 h-4" />
          Book Consultation
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {aptList.map((apt) => (
          <div key={apt.id} className="glass-card p-5 border border-slate-800 space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="badge-cyan text-[10px]">{apt.type}</span>
                <span className={apt.status === 'Upcoming' ? 'badge-emerald text-[9px]' : 'badge-amber text-[9px]'}>
                  {apt.status}
                </span>
              </div>

              <h3 className="font-extrabold text-base text-white">{apt.doctorName}</h3>
              <p className="text-xs text-slate-400">Patient: {apt.patientName}</p>

              <div className="flex items-center gap-4 text-xs font-mono text-slate-300 pt-1">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" /> {apt.date}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" /> {apt.time}
                </span>
              </div>
            </div>

            {apt.meetingLink && apt.status === 'Upcoming' && (
              <a
                href={apt.meetingLink}
                target="_blank"
                rel="noreferrer"
                className="btn-primary text-xs justify-center py-2 text-center"
              >
                <Video className="w-4 h-4" />
                Join Virtual Video Room
              </a>
            )}
          </div>
        ))}
      </div>

      {showBookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-md glass-card p-6 border border-cyan-500/40 space-y-4">
            <h3 className="font-extrabold text-base text-white">Book Consultation Session</h3>

            <form onSubmit={handleBook} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-bold block">Consultation Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as any)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white"
                >
                  <option value="Digital Twin Review">Digital Twin Review</option>
                  <option value="Virtual Consultation">Virtual Consultation</option>
                  <option value="In-Person Rehab">In-Person Rehab</option>
                  <option value="Neurology Follow-up">Neurology Follow-up</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-bold block">Preferred Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-bold block">Preferred Time</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white"
                />
              </div>

              {errorMessage && <p role="alert" className="text-rose-400">{errorMessage}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBookModal(false)} className="btn-secondary py-2 px-4">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary py-2 px-5 disabled:opacity-50">
                  Confirm Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
