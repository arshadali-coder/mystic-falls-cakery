import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { safeShopReturn } from '../lib/navigation';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setAuthError(error.message);
        }
        setSession(data?.session || null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      setAuthError('');
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (returnTo = '/account') => {
    if (!supabase) {
      setAuthError(
        'Google sign-in is currently unavailable. You can continue as a guest.'
      );
      return { error: new Error('Supabase not configured') };
    }
    setAuthError('');
    try { sessionStorage.setItem('mfc_login_return', safeShopReturn(returnTo)); } catch {}
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) {
      setAuthError(error.message || 'Unable to start Google sign-in.');
    }
    return { data, error };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return { error: null };
    setAuthError('');
    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(error.message || 'Unable to sign out right now.');
    }
    return { error };
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      accessToken: session?.access_token || null,
      loading,
      authError,
      isConfigured: isSupabaseConfigured,
      signInWithGoogle,
      signOut,
      clearAuthError: () => setAuthError(''),
    }),
    [session, loading, authError, signInWithGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
