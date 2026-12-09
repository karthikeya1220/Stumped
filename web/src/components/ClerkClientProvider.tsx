'use client';

import { ClerkProvider, useAuth } from '@clerk/react';
import React, { createContext, useContext, useEffect } from 'react';
import { setClerkTokenGetter } from '@/lib/api';

interface ClerkAuthState {
  hasClerk: boolean;
  isLoaded: boolean;
  isSignedIn: boolean;
}

const ClerkAuthContext = createContext<ClerkAuthState>({
  hasClerk: false,
  isLoaded: true,
  isSignedIn: false,
});

export function useClerkAuthState() {
  return useContext(ClerkAuthContext);
}

function ClerkBridge({ children }: { children: React.ReactNode }) {
  const { getToken, isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    setClerkTokenGetter(() => getToken());
    return () => setClerkTokenGetter(null);
  }, [getToken]);

  return (
    <ClerkAuthContext.Provider value={{ hasClerk: true, isLoaded, isSignedIn: Boolean(isSignedIn) }}>
      {children}
    </ClerkAuthContext.Provider>
  );
}

export function ClerkClientProvider({ children }: { children: React.ReactNode }) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
  if (!publishableKey) {
    return (
      <ClerkAuthContext.Provider value={{ hasClerk: false, isLoaded: true, isSignedIn: false }}>
        {children}
      </ClerkAuthContext.Provider>
    );
  }
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkBridge>{children}</ClerkBridge>
    </ClerkProvider>
  );
}
