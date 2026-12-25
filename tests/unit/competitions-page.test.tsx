// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompetitionsPage } from '../../src/pages/Competitions';
import { COMPETITION_DND_TYPE, PORTFOLIO_ITEM_DND_TYPE } from '../../src/lib/portfolio';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/competitions']}>
      <Routes>
        <Route path="/competitions" element={<CompetitionsPage />} />
        <Route path="/" element={<p>Main page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('CompetitionsPage', () => {
  it('renders the heading and seeded competitions, without a redundant back button', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: /free competitions worth your time/i })).toBeTruthy();

    // The header logo already links home, so no duplicate back button on this page.
    expect(screen.queryByRole('link', { name: /back to main page/i })).toBeNull();
    expect(screen.getByText(/Data & storage notice/)).toBeTruthy();
    expect(document.body.textContent).toContain('qualify through your country');
    expect(document.body.textContent).toContain('stored only on this device');

    expect(screen.getByText(/Purple Comet! Math Meet/)).toBeTruthy();
    expect(screen.getByText(/Blue Ocean Student Entrepreneur Competition/)).toBeTruthy();
    expect(screen.getAllByText('Free entry').length).toBeGreaterThanOrEqual(15);
    expect(screen.getAllByText('Paid entry').length).toBeGreaterThanOrEqual(1); // the Math Kangaroo example (badge + filter option)
    expect(screen.getByText(/18 competitions listed/)).toBeTruthy();
  });

  it('adds a competition to the portfolio and shows tracker controls', () => {
    renderPage();
    const addButtons = screen.getAllByRole('button', { name: /add to my portfolio/i });
    fireEvent.click(addButtons[0]!);

    expect(screen.getAllByText(/In my portfolio ✓/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('heading', { name: /my portfolio \(1\)/i })).toBeTruthy();
    expect(screen.getByLabelText(/portfolio status for/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /export checklist/i })).toBeTruthy();
  });

  it('filters paid competitions out when Free entry only is selected', () => {
    renderPage();
    expect(screen.getAllByText(/Math Kangaroo \(USA\)/).length).toBeGreaterThanOrEqual(1);
    const feeSelect = document.querySelector('#comp-fee');
    expect(feeSelect).toBeTruthy();
    fireEvent.change(feeSelect!, { target: { value: 'free' } });
    expect(screen.queryAllByText(/Math Kangaroo \(USA\)/)).toHaveLength(0);
    expect(screen.getByText(/Purple Comet! Math Meet/)).toBeTruthy();
    // The paid example is still counted in the unfiltered total line via filter summary.
    expect(within(document.body).getByText(/17 match your filters/)).toBeTruthy();
  });

  it('adds a competition by dragging its card into the portfolio drop zone', () => {
    renderPage();
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: vi.fn((type: string, value: string) => {
        store.set(type, value);
      }),
      getData: vi.fn((type: string) => store.get(type) ?? ''),
      types: [COMPETITION_DND_TYPE],
      effectAllowed: '',
      dropEffect: '',
    };

    const card = screen.getByText('Blue Ocean Student Entrepreneur Competition').closest('article');
    expect(card).toBeTruthy();
    fireEvent.dragStart(card!, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(COMPETITION_DND_TYPE, 'blue-ocean-student-entrepreneur');

    const zone = document.querySelector('.portfolio-dropzone');
    expect(zone).toBeTruthy();
    fireEvent.dragOver(zone!, { dataTransfer });
    expect(zone!.className).toContain('portfolio-dropzone--active');

    fireEvent.drop(zone!, { dataTransfer });
    expect(screen.getAllByRole('heading', { name: /my portfolio \(1\)/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText(/portfolio status for Blue Ocean/i)).toBeTruthy();
  });

  it('reorders portfolio items by dragging one onto another', () => {
    renderPage();
    const addButtons = screen.getAllByRole('button', { name: /add to my portfolio/i });
    fireEvent.click(addButtons[0]!); // earliest deadline in the grid
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);

    const names = () =>
      Array.from(document.querySelectorAll('.portfolio-item h3')).map((el) => el.textContent?.trim());
    const before = names();
    expect(before).toHaveLength(2);

    const items = document.querySelectorAll('.portfolio-item');
    const draggedName = before[0];
    const dataTransfer = {
      setData: vi.fn(),
      getData: vi.fn((type: string) => (type === PORTFOLIO_ITEM_DND_TYPE ? 'math-kangaroo-usa' : '')),
      types: [PORTFOLIO_ITEM_DND_TYPE],
      effectAllowed: '',
      dropEffect: '',
    };
    fireEvent.dragStart(items[0]!, { dataTransfer });
    // jsdom rects are all zero, so the drop position resolves to "after" the second item.
    fireEvent.dragOver(items[1]!, { dataTransfer });
    expect(items[1]!.className).toContain('portfolio-item--insert-after');
    fireEvent.drop(items[1]!, { dataTransfer });

    expect(names()).toEqual([before[1], draggedName]);
  });

  it('triggers the browser PDF print flow from the shareable PDF button', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /download pdf/i }));
    expect(print).toHaveBeenCalledTimes(1);
    // The print-only sheet carries the portfolio rows for the PDF.
    const sheet = document.querySelector('.print-sheet');
    expect(sheet?.textContent).toContain('My Competitions Portfolio');
  });
});
