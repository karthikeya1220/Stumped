'use client';

import { ClerkProvider, useAuth } from '@clerk/react';
import React, { useEffect } from 'react';
import { setClerkTokenGetter } from '@/lib/api';

function ClerkTokenSync() {
  const { getToken } = useAuth();
  useEffect(() => {
    setClerkTokenGetter(() => getToken());
    return () => setClerkTokenGetter(null);
  }, [getToken]);
  return null;
}

export function ClerkClientProvider({ children }: { children: React.ReactNode }) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
  if (!publishableKey) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkTokenSync />
      {children}
    </ClerkProvider>
  );
}
