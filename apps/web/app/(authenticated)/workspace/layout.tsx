import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Workspace } from '@/components/workspace';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (!jar.has('oda_access') && !jar.has('oda_refresh')) redirect('/sign-in');
  return <Workspace>{children}</Workspace>;
}
