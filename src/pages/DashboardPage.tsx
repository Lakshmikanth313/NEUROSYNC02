import React from 'react';
import { Layout } from '../components/Layout';
import { PatientDashboardContent } from '../components/PatientDashboardContent';
import { useAuth } from '../context/AuthContext';
import { usePatientRealtime } from '../hooks/usePatientRealtime';

export const DashboardPage: React.FC = () => {
  const { user, profile } = useAuth();
  const realtimeStatus = usePatientRealtime(user?.id);

  if (!user || !profile) {
    return null;
  }

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <PatientDashboardContent
        patientId={user.id}
        patientName={profile.full_name}
        canAcknowledgeAlerts
      />
    </Layout>
  );
};
