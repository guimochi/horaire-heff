// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import type { Course, Snapshot } from '../../src/shared/types';
import type { Schedule } from '../../src/app/data';
import { Day } from '../../src/app/views/Day';
import { Week } from '../../src/app/views/Week';

const NOW = new Date('2026-11-23T08:40:00Z'); // lun. 09:40 Brussels
const P = 'BA3 - S3 - EPS';
const c = (date: string, subject: string): Course => ({ date, start: '09:00', end: '12:00', subject, teacher: '', room: 'A1', group: '', cancelled: false, extra: [] });
const WEEKS = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
const snap: Snapshot = { promo: P, fetchedAt: '2026-11-23T08:30:00.000Z', weeks: WEEKS,
  courses: [c('2026-11-24', 'Maths'), c('2026-12-08', 'Histoire'), c('2026-12-10', 'Musique')] };
const ready: Schedule = { state: 'ready', snapshot: snap, lastSuccess: '2026-11-23T08:30:00.000Z' };
const props = { promo: P, schedule: ready, changes: [], now: NOW, retry: () => {} };
const pick = (v: string) => fireEvent.input(screen.getByLabelText('Aller à une date'), { target: { value: v } });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('go to a date', () => {
  it('day_view_jumps_to_the_picked_day', () => {
    render(<Day {...props} />);
    pick('2026-12-08');
    expect(screen.getByText('Mardi 8 décembre', { selector: 'p' })).toBeTruthy();
    expect(screen.getByText('Histoire')).toBeTruthy();
  });

  it('picker_offers_only_the_days_of_published_weeks', () => {
    render(<Day {...props} schedule={{ ...ready, snapshot: { ...snap, weeks: ['2026-11-23', '2026-12-07'] } }} />);
    const select = screen.getByLabelText('Aller à une date') as HTMLSelectElement;
    expect([...select.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['23 – 28 novembre', '7 – 12 décembre']);
    expect([...select.options].map((o) => o.value)).toEqual([
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28',
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect(select.selectedOptions[0].textContent).toBe('Lundi 23 novembre');
  });

  it('picker_offers_sunday_only_when_it_is_today', () => {
    render(<Day {...props} now={new Date('2026-11-29T10:00:00Z')} />);
    const select = screen.getByLabelText('Aller à une date') as HTMLSelectElement;
    expect(select.value).toBe('2026-11-29');
    pick('2026-11-30');
    expect([...select.options].map((o) => o.value).filter((d) => new Date(d).getUTCDay() === 0)).toEqual(['2026-11-29']); // way back to today
  });

  it('week_view_arrival_scrolls_today_or_the_next_day_with_courses_to_top', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<Week {...props} />); // Monday 23 has no course: Tuesday 24 is the next one
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((scroll.mock.contexts[0] as HTMLElement).dataset.date).toBe('2026-11-24');
  });

  it('week_view_arrival_on_another_week_does_not_scroll', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<Week {...props} now={new Date('2026-11-29T10:00:00Z')} />); // Sunday: the view opens on next week
    expect(scroll).not.toHaveBeenCalled();
  });

  it('week_view_switches_week_and_scrolls_the_picked_day_to_top', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<Week {...props} />);
    scroll.mockClear(); // drop the arrival scroll to today
    pick('2026-12-08');
    expect(screen.getByText('7 – 12 décembre')).toBeTruthy();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((scroll.mock.contexts[0] as HTMLElement).dataset.date).toBe('2026-12-08');
    expect((screen.getByLabelText('Aller à une date') as HTMLSelectElement).value).toBe('2026-12-08'); // reopens on the picked day
  });

  it('week_view_no_later_day_with_courses_fills_the_page_with_the_last_day', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<Week {...props} />);
    scroll.mockClear(); // drop the arrival scroll to today
    pick('2026-12-11');
    expect((scroll.mock.contexts[0] as HTMLElement).dataset.date).toBe('2026-12-10');
  });

  it('week_view_empty_day_scrolls_to_the_next_day_with_courses', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<Week {...props} />);
    scroll.mockClear(); // drop the arrival scroll to today
    pick('2026-12-09');
    expect((scroll.mock.contexts[0] as HTMLElement).dataset.date).toBe('2026-12-10');
    // Same date again still scrolls: the touch clears the selection, else the browser sends no event for an unchanged value.
    const select = screen.getByLabelText('Aller à une date') as HTMLSelectElement;
    fireEvent.pointerDown(select);
    expect(select.selectedIndex).toBe(-1);
    pick('2026-12-09');
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('closing_the_picker_without_a_choice_puts_the_shown_day_back', () => {
    render(<Day {...props} />);
    const select = screen.getByLabelText('Aller à une date') as HTMLSelectElement;
    fireEvent.pointerDown(select);
    fireEvent.blur(select);
    expect(select.value).toBe('2026-11-23');
  });

  it('week_view_resumed_the_next_day_selects_today', () => {
    Element.prototype.scrollIntoView = vi.fn();
    const { rerender } = render(<Week {...props} />);
    rerender(<Week {...props} now={new Date('2026-11-24T08:40:00Z')} />);
    expect((screen.getByLabelText('Aller à une date') as HTMLSelectElement).value).toBe('2026-11-24');
  });
});

describe('week view: swipe up at the bottom shows the next week below', () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); }); // missing in jsdom
  const size = (el: Element, scrollTop: number) => Object.entries({ scrollHeight: 1000, clientHeight: 600, scrollTop })
    .forEach(([k, value]) => Object.defineProperty(el, k, { value, configurable: true, writable: true }));
  const swipe = (dx: number, dy: number, scrollTop = 400) => {
    const el = document.querySelector('.view')!;
    size(el, scrollTop);
    fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 500 }] });
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 200 + dx, clientY: 500 + dy }] });
  };
  const dates = () => [...document.querySelectorAll<HTMLElement>('.week-day')].map((el) => el.dataset.date);
  const weeks = () => screen.getAllByRole('heading').map((h) => h.textContent).filter((t) => /semaine/i.test(t!));

  it('appends_one_week_per_swipe_until_the_last_published_one', () => {
    render(<Week {...props} />);
    swipe(0, -80);
    expect(weeks()).toEqual(['Cette semaine', 'Semaine prochaine']);
    swipe(0, -80);
    expect(weeks()).toEqual(['Cette semaine', 'Semaine prochaine', 'Dans 2 semaines']);
    expect(dates()).toEqual(['2026-11-24', '2026-12-08', '2026-12-10']);
    swipe(0, -80);
    expect(screen.queryByRole('button', { name: 'Afficher la semaine suivante' })).toBeNull();
    swipe(0, -80); // nothing left to add
    expect(weeks()).toHaveLength(4);
  });

  it('ignores_swipes_that_start_above_the_bottom_go_down_sideways_or_are_short', () => {
    render(<Week {...props} />);
    swipe(0, -80, 300); // this one only reaches the bottom
    swipe(0, 80);
    swipe(-100, -80);
    swipe(0, -30);
    expect(weeks()).toEqual(['Cette semaine']);
  });

  it('picking_a_date_of_a_shown_week_keeps_the_added_weeks', () => {
    render(<Week {...props} />);
    swipe(0, -80);
    swipe(0, -80);
    pick('2026-12-08');
    expect(weeks()).toEqual(['Cette semaine', 'Semaine prochaine', 'Dans 2 semaines']);
    expect((vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1) as HTMLElement).dataset.date).toBe('2026-12-08');
    expect((screen.getByLabelText('Aller à une date') as HTMLSelectElement).value).toBe('2026-12-08');
    pick('2026-12-14'); // not shown: starts again from that week
    expect(weeks()).toEqual(['Dans 3 semaines']);
  });

  it('the_hint_is_a_button_and_the_arrows_go_back_to_a_single_week', () => {
    render(<Week {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la semaine suivante' }));
    expect(weeks()).toEqual(['Cette semaine', 'Semaine prochaine']);
    expect(document.activeElement?.textContent).toBe('Semaine prochaine'); // focus follows the added week
    fireEvent.click(screen.getByLabelText('Semaine suivante'));
    expect(weeks()).toEqual(['Semaine prochaine']);
    fireEvent.click(screen.getByLabelText('Semaine précédente'));
    expect(weeks()).toEqual(['Cette semaine']);
  });
});

describe('week view: why there is nothing further', () => {
  beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); }); // missing in jsdom
  const UNPUBLISHED = "L'école n'a pas encore publié les semaines suivantes.";
  const WINDOW = "L'horaire s'affiche jusqu'à 3 semaines à l'avance.";
  const PAST = "L'app n'affiche pas les semaines passées.";
  const withWeeks = (weeks: string[]): Schedule => ({ ...ready, snapshot: { ...snap, weeks } });
  const status = () => screen.getByRole('status').textContent;
  const arrow = (name: string) => screen.getByRole('button', { name });

  it('a_blocked_arrow_says_why', () => {
    render(<Week {...props} schedule={withWeeks(['2026-11-23'])} />);
    expect(status()).toBe('');
    fireEvent.click(arrow('Semaine suivante'));
    expect(status()).toBe(UNPUBLISHED);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe(PAST);
  });

  it('the_reason_goes_away_when_the_week_changes', () => {
    render(<Week {...props} />);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe(PAST);
    fireEvent.click(arrow('Semaine suivante'));
    expect(status()).toBe('');
  });

  it('the_reason_goes_away_when_the_next_week_gets_published', () => {
    const { rerender } = render(<Week {...props} schedule={withWeeks(['2026-11-23'])} />);
    fireEvent.click(arrow('Semaine suivante'));
    rerender(<Week {...props} />);
    expect(status()).toBe('');
  });

  it('the_page_ends_with_the_reason_only_after_the_last_week', () => {
    const { rerender } = render(<Week {...props} />);
    expect(screen.queryByText(WINDOW)).toBeNull();
    pick('2026-12-14');
    expect(screen.getByText(WINDOW)).toBeTruthy(); // the app's own limit, not the school's
    rerender(<Week {...props} schedule={withWeeks(['2026-11-23'])} />);
    expect(screen.getByText(UNPUBLISHED)).toBeTruthy();
  });

  it('before_a_first_week_still_to_come_nothing_is_published', () => {
    render(<Week {...props} schedule={withWeeks(['2026-12-07', '2026-12-14'])} />);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe("L'école n'a rien publié avant cette semaine.");
  });

  it('old_data_is_not_blamed_on_the_school', () => {
    render(<Week {...props} now={new Date('2026-11-30T04:00:00Z')} />); // next Monday, before the first sync
    pick('2026-12-14');
    expect(screen.queryByText(UNPUBLISHED)).toBeNull();
    expect(screen.getByText(WINDOW)).toBeTruthy();
  });

  it('the_reason_goes_away_the_next_day', () => {
    const { rerender } = render(<Week {...props} />);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe(PAST);
    rerender(<Week {...props} now={new Date('2026-11-24T08:40:00Z')} />);
    expect(status()).toBe('');
  });
});
