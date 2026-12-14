import { Activity } from 'lucide-react';
import { HealthStatus } from '@/components/health-status';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground sm:px-10">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3">
          <div className="flex items-center gap-3 text-primary">
            <Activity aria-hidden="true" />
            <span className="text-sm font-semibold uppercase tracking-[0.16em]">
              Online Doctors Africa
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Platform status</h1>
          <p className="max-w-xl text-muted-foreground">
            A live check that confirms the web app, API, Postgres, and Redis are connected.
          </p>
        </header>
        <HealthStatus />
      </div>
    </main>
  );
}
