import { useEffect, useState } from 'react';
import { neurosyncStore, type AppDatabaseState } from '../services/neurosyncStore';

export function useNeuroSyncState(): AppDatabaseState {
  const [state, setState] = useState<AppDatabaseState>(() => neurosyncStore.getState());

  useEffect(() => {
    return neurosyncStore.subscribe(() => {
      setState(neurosyncStore.getState());
    });
  }, []);

  return state;
}
