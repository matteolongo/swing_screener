import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import NotFound from './NotFound';
import { t } from '@/i18n/t';

describe('NotFound', () => {
  it('renders a 404 page naming the path, with a link to Daily review', () => {
    render(
      <MemoryRouter initialEntries={['/screener-old']}>
        <Routes>
          <Route path="/today" element={<p>today</p>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: t('notFound.title') })).toBeInTheDocument();
    expect(screen.getByText(t('notFound.description', { path: '/screener-old' }))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('notFound.action') })).toHaveAttribute('href', '/today');
  });
});
