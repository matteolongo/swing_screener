import { lazy } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/mocks/server';
import { API_BASE_URL } from '@/lib/api';
import { Route, Routes } from 'react-router-dom';
import MainLayout from './MainLayout';
import { renderWithProviders } from '@/test/utils';
import { t } from '@/i18n/t';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useOnboardingStore } from '@/stores/onboardingStore';

const NeverLoads = lazy(() => new Promise<never>(() => undefined));

describe('MainLayout', () => {
  it('keeps the shell visible and shows a page skeleton while a lazy route loads', async () => {
    useOnboardingStore.setState({ status: 'dismissed' });
    server.use(
      http.get(`${API_BASE_URL}/api/auth/session`, () =>
        HttpResponse.json({ authenticated: true, role: 'viewer', csrf_token: 'csrf', user: { subject: 'u', name: 'U', email: 'u@example.com' } }),
      ),
    );
    renderWithProviders(
      <AuthProvider>
        <Routes>
          <Route path="/" element={<MainLayout />}>
            <Route path="slow" element={<NeverLoads />} />
          </Route>
        </Routes>
      </AuthProvider>,
      { route: '/slow', router: 'memory' },
    );

    expect(await screen.findByRole('status', { name: t('common.loadingPage') })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    expect(screen.queryByText('Loading page...')).not.toBeInTheDocument();
  });

  it('skips the onboarding orders/positions requests once onboarding is dismissed', async () => {
    useOnboardingStore.setState({ status: 'dismissed' });
    const seen: string[] = [];
    server.use(
      http.get(`${API_BASE_URL}/api/auth/session`, () =>
        HttpResponse.json({ authenticated: true, role: 'viewer', csrf_token: 'csrf', user: { subject: 'u', name: 'U', email: 'u@example.com' } }),
      ),
      http.get(`${API_BASE_URL}/api/portfolio/orders/local`, ({ request }) => { seen.push(request.url); return HttpResponse.json({ orders: [], asof: '2026-05-16' }); }),
      http.get(`${API_BASE_URL}/api/portfolio/positions`, ({ request }) => { seen.push(request.url); return HttpResponse.json({ positions: [], asof: '2026-05-16' }); }),
    );
    renderWithProviders(
      <AuthProvider>
        <Routes>
          <Route path="/" element={<MainLayout />}>
            <Route path="slow" element={<NeverLoads />} />
          </Route>
        </Routes>
      </AuthProvider>,
      { route: '/slow', router: 'memory' },
    );

    await screen.findByRole('navigation', { name: 'Primary navigation' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toEqual([]);
  });
});
