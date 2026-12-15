import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  fetchMyWorkspaceContext,
  getProfile,
  getSession,
  onAuthStateChange,
  signOut as apiSignOut,
} from '@/lib/api';
import type { Profile, WorkspaceContextData } from '@/types/board';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  workspaceContext: WorkspaceContextData | null;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspaceContext, setWorkspaceContext] =
    useState<WorkspaceContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (userId: string) => {
    setError(null);
    const [prof, ws] = await Promise.all([
      getProfile(userId),
      fetchMyWorkspaceContext(userId),
    ]);
    setProfile(prof);
    setWorkspaceContext(ws);
  }, []);

  useEffect(() => {
    let mounted = true;

    getSession()
      .then(async (initialSession) => {
        if (!mounted) return;
        setSession(initialSession);
        if (initialSession?.user) {
          await loadUserContext(initialSession.user.id);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load session');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscription } = onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        loadUserContext(nextSession.user.id).catch((err) => {
          if (mounted) {
            setError(err instanceof Error ? err.message : 'Failed to load profile');
          }
        });
      } else {
        setProfile(null);
        setWorkspaceContext(null);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return;
    const prof = await getProfile(session.user.id);
    setProfile(prof);
  }, [session?.user]);

  const refreshWorkspace = useCallback(async () => {
    if (!session?.user) return;
    const ws = await fetchMyWorkspaceContext(session.user.id);
    setWorkspaceContext(ws);
  }, [session?.user]);

  const signOut = useCallback(async () => {
    await apiSignOut();
    setSession(null);
    setProfile(null);
    setWorkspaceContext(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        workspaceContext,
        loading,
        error,
        refreshProfile,
        refreshWorkspace,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
