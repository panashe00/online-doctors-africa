import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = __ENV.BASE_URL;
const cookie = __ENV.SESSION_COOKIE;

if (!baseUrl || !cookie) throw new Error('Set BASE_URL and SESSION_COOKIE to a synthetic staging patient session.');

export const options = {
  vus: Number(__ENV.VUS || 2),
  duration: __ENV.DURATION || '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:ledger}': ['p(95)<500'],
    'http_req_duration{endpoint:queue}': ['p(95)<500'],
  },
};

export default function () {
  const headers = { Cookie: cookie, Accept: 'application/json' };
  const ledger = http.get(`${baseUrl}/ledger/wallet`, { headers, tags: { endpoint: 'ledger' } });
  check(ledger, { 'ledger wallet is available': (response) => response.status === 200 });

  const queue = http.get(`${baseUrl}/queue/mine`, { headers, tags: { endpoint: 'queue' } });
  check(queue, { 'queue list is available': (response) => response.status === 200 });
  sleep(1);
}
