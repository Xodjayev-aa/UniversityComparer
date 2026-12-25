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

  it('separates planned from completed and shows completion fields only once submitted', () => {
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);
    const addedName = screen.getByLabelText(/portfolio status for/i).getAttribute('aria-label')!.replace('Portfolio status for ', '');

    // A newly added (Interested) item sits in Planned / In progress, with no completion fields yet.
    expect(screen.getByRole('heading', { name: /Planned \/ In progress \(1\)/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Completed \(Portfolio\) \(0\)/i })).toBeTruthy();
    expect(screen.queryByLabelText(/Year completed/i)).toBeNull();
    const plannedGroup = document.querySelector('.portfolio-group--planned');
    expect(plannedGroup?.textContent).toContain(addedName);
    expect(document.querySelector('.portfolio-group--completed')?.textContent).not.toContain(addedName);

    // Marking it Submitted / Completed moves it to Completed and reveals the optional fields.
    fireEvent.change(screen.getByLabelText(/portfolio status for/i), { target: { value: 'submitted' } });
    expect(screen.getByRole('heading', { name: /Planned \/ In progress \(0\)/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Completed \(Portfolio\) \(1\)/i })).toBeTruthy();
    expect(document.querySelector('.portfolio-group--completed')?.textContent).toContain(addedName);

    fireEvent.change(screen.getByLabelText(/Year completed/i), { target: { value: '2026' } });
    fireEvent.change(screen.getByLabelText(/Result \/ Award/i), { target: { value: 'Gold Medal' } });
    fireEvent.change(screen.getByLabelText(/Project \/ Certificate link/i), {
      target: { value: 'https://example.com/certificate.pdf' },
    });
    expect((screen.getByLabelText(/Year completed/i) as HTMLInputElement).value).toBe('2026');
    expect((screen.getByLabelText(/Result \/ Award/i) as HTMLInputElement).value).toBe('Gold Medal');
  });

  it('triggers the browser PDF print flow from the shareable PDF button', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);

    // Planned-only by default: the University Portfolio PDF stays disabled.
    const pdfButton = screen.getByRole('button', { name: /download pdf \(university portfolio\)/i });
    expect((pdfButton as HTMLButtonElement).disabled).toBe(true);
    const sheetBefore = document.querySelector('.print-sheet');
    expect(sheetBefore?.textContent).toContain('University Portfolio');
    expect(sheetBefore?.textContent).toContain('Completed entries only (0)');

    // Once submitted (with completion details), the PDF contains that entry only.
    fireEvent.change(screen.getByLabelText(/portfolio status for/i), { target: { value: 'submitted' } });
    fireEvent.change(screen.getByLabelText(/Year completed/i), { target: { value: '2027' } });
    fireEvent.change(screen.getByLabelText(/Result \/ Award/i), { target: { value: 'Finalist' } });
    fireEvent.change(screen.getByLabelText(/Project \/ Certificate link/i), {
      target: { value: 'https://example.com/finalist-certificate' },
    });
    expect((pdfButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(pdfButton);
    expect(print).toHaveBeenCalledTimes(1);
    const sheet = document.querySelector('.print-sheet');
    expect(sheet?.textContent).toContain('University Portfolio');
    expect(sheet?.textContent).toContain('Completed entries only (1)');
    expect(sheet?.textContent).toContain('Finalist');
    expect(sheet?.textContent).toContain('2027');
    expect(sheet?.textContent).toContain('https://example.com/finalist-certificate');
  });

  it('includes planned entries in the PDF only when the opt-in toggle is on', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    print.mockClear();
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: /add to my portfolio/i })[0]!);
    const plannedName = screen
      .getAllByLabelText(/portfolio status for/i)[0]!
      .getAttribute('aria-label')!
      .replace('Portfolio status for ', '');

    // Default: planned entries are excluded, so the PDF button is disabled.
    const pdfButton = screen.getByRole('button', { name: /download pdf \(university portfolio\)/i });
    expect((pdfButton as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelector('.print-sheet')?.textContent).not.toContain(plannedName);

    // Opting in adds the planned list to the same PDF and enables the button.
    fireEvent.click(screen.getByLabelText(/Include planned \/ in-progress competitions in the PDF/i));
    expect((pdfButton as HTMLButtonElement).disabled).toBe(false);
    const sheet = document.querySelector('.print-sheet');
    expect(sheet?.textContent).toContain(plannedName);
    expect(sheet?.textContent).toContain('Includes 2 entries: completed plus planned');

    fireEvent.click(pdfButton);
    expect(print).toHaveBeenCalledTimes(1);
  });
});
