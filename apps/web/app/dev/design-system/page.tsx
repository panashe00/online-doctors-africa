import { notFound } from 'next/navigation';
import { DashboardDemo } from './dashboard-demo';

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <DashboardDemo />;
}
