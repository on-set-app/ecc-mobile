import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { getPrelaunchRole, type PrelaunchRole } from './prelaunchRole';

interface PrelaunchRoleContextValue {
  role: PrelaunchRole | null;
  ready: boolean;
  refresh: () => Promise<void>;
}

const PrelaunchRoleContext = createContext<PrelaunchRoleContextValue>({
  role: null,
  ready: false,
  refresh: async () => {},
});

export function PrelaunchRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<PrelaunchRole | null>(null);
  const [ready, setReady] = useState(false);

  async function refresh() {
    const value = await getPrelaunchRole();
    setRole(value);
    setReady(true);
  }

  // State is set in the read's callback, not synchronously in the effect.
  useEffect(() => {
    let cancelled = false;
    void getPrelaunchRole().then((value) => {
      if (cancelled) return;
      setRole(value);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PrelaunchRoleContext.Provider value={{ role, ready, refresh }}>
      {children}
    </PrelaunchRoleContext.Provider>
  );
}

export function usePrelaunchRole(): PrelaunchRoleContextValue {
  return useContext(PrelaunchRoleContext);
}
