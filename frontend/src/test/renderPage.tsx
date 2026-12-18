import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ToastContainer from '../components/ToastContainer';
import { ToastProvider } from '../contexts/ToastContext';

/** Renders a page with routing and toasts. Other routes show "at <path>". */
export function renderPage(page: ReactNode, { path, url }: { path: string; url: string } = { path: '/', url: '/' }) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="/admin" element="at /admin" />
        </Routes>
        <ToastContainer />
      </MemoryRouter>
    </ToastProvider>,
  );
}
