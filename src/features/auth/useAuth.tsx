import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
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
  const loadSeqRef = useRef(0);

  const loadUserContext = useCallback(async (userId: string) => {
    const seq = ++loadSeqRef.current;
    setError(null);
    const [prof, ws] = await Promise.all([
      getProfile(userId),
      fetchMyWorkspaceContext(userId),
    ]);
    if (seq !== loadSeqRef.current) return;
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

    const { data: subscription } = onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          loadUserContext(nextSession.user.id).catch((err) => {
            if (mounted) {
              setError(
                err instanceof Error ? err.message : 'Failed to load profile',
              );
            }
          });
        }
      } else {
        loadSeqRef.current += 1;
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
    const seq = ++loadSeqRef.current;
    const prof = await getProfile(session.user.id);
    if (seq !== loadSeqRef.current) return;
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
