// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MajorsPage } from '../../src/pages/Majors';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/majors']}>
      <Routes>
        <Route path="/majors" element={<MajorsPage />} />
        <Route path="/competitions" element={<p>All competitions</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('MajorsPage', () => {
  it('renders the questionnaire and keeps submit disabled until a signal is picked', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: /not sure what to study/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /coding & computers/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /show my matches/i })).toHaveProperty('disabled', true);
  });

  it('matches majors, links competitions, adds to portfolio, and resets', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /coding & computers/i }));
    fireEvent.click(screen.getByRole('button', { name: /analyzing data/i }));
    const submit = screen.getByRole('button', { name: /show my matches/i });
    expect(submit).toHaveProperty('disabled', false);
    fireEvent.click(submit);

    expect(screen.getByRole('heading', { name: /majors worth exploring/i })).toBeTruthy();
    expect(screen.getAllByText(/1\. (Computer Science|AI & Data Science)/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Relevant free competitions/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Try before you commit/).length).toBeGreaterThanOrEqual(1);

    // A matching competition can be added straight to the portfolio.
    const addButtons = screen.getAllByRole('button', { name: /add .* to my portfolio/i });
    expect(addButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(addButtons[0]!);
    expect(screen.getAllByText(/In portfolio ✓/).length).toBeGreaterThanOrEqual(1);

    // PDF save triggers the browser print flow over the print sheet.
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: /save results \(pdf\)/i }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.print-sheet')?.textContent).toContain('Find My Major');

    // Reset clears answers and results.
    fireEvent.click(screen.getAllByRole('button', { name: /reset & try again/i })[0]!);
    expect(screen.queryByRole('heading', { name: /majors worth exploring/i })).toBeNull();
    expect(screen.getByRole('button', { name: /show my matches/i })).toHaveProperty('disabled', true);
  });
});
