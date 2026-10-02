'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isRole } from '@thalai/shared';

export default function DashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const localRole = typeof window !== 'undefined' ? localStorage.getItem('role') : null;
    const role = isRole(localRole) ? localRole : null;

    if (!role) {
      router.replace('/login');
      return;
    }

    localStorage.setItem('role', role);
    router.replace(`/dashboard/${role}`);
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">
      Redirecting to your dashboard...
    </main>
  );
}
