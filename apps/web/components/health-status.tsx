'use client';

import { useQuery } from '@tanstack/react-query';
import { createApiClient } from '@oda/contracts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const api = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000');

async function loadHealth() {
  const { data, error, response } = await api.GET('/health');
  if (error || !data || !response.ok) throw new Error('API health check failed');
  return data;
}

export function HealthStatus() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: loadHealth,
    retry: 1,
  });

  return (
    <Card aria-live="polite">
      <CardHeader>
        <CardTitle>Service status</CardTitle>
        <CardDescription>Live checks from the API and its backing services.</CardDescription>
      </CardHeader>
      <CardContent>
        {isPending && <p role="status">Checking services…</p>}
        {isError && (
          <div className="space-y-3">
            <p role="alert">Services are unavailable.</p>
            <button
              className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {data && (
          <dl className="grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">API</dt>
              <dd className="font-medium">{data.status === 'ok' ? 'Connected' : 'Unavailable'}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Postgres</dt>
              <dd className="font-medium">
                {data.checks.database === 'ok' ? 'Connected' : 'Unavailable'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Redis</dt>
              <dd className="font-medium">
                {data.checks.redis === 'ok' ? 'Connected' : 'Unavailable'}
              </dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
