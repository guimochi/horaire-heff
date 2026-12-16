// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import type { Course, Snapshot } from '../../src/shared/types';
import type { Schedule } from '../../src/app/data';
import { longDate } from '../../src/app/model';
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
// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
const openCalendar = () => { fireEvent.click(screen.getByRole('button', { name: 'Aller à une date' })); return within(screen.getByRole('dialog')); };
const day = (cal: ReturnType<typeof within>, date: string) => cal.queryByRole('button', { name: new RegExp(`^${longDate(date)}(,|$)`) }) as HTMLButtonElement | null;
/** Opens the calendar, turns the pages forward up to the date's month, taps the day. */
const pick = (date: string) => {
  const cal = openCalendar();
  while (!day(cal, date)) fireEvent.click(cal.getByRole('button', { name: 'Mois suivant' }));
  fireEvent.click(day(cal, date)!);
};
const selected = () => {
  const cal = openCalendar();
  const label = cal.getByRole('button', { pressed: true }).getAttribute('aria-label');
  fireEvent.click(cal.getByRole('button', { name: 'Fermer' }));
  return label;
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('go to a date', () => {
  it('day_view_jumps_to_the_picked_day', () => {
    render(<Day {...props} />);
    pick('2026-12-08');
    expect(screen.getByText('Mardi 8 décembre')).toBeTruthy();
    expect(screen.getByText('Histoire')).toBeTruthy();
  });

  it('calendar_shows_course_days_and_blocks_unpublished_ones', () => {
    const courses = [...snap.courses, { ...c('2026-12-11', 'Gym'), cancelled: true }];
    render(<Day {...props} schedule={{ ...ready, snapshot: { ...snap, courses, weeks: ['2026-11-23', '2026-12-07'] } }} />);
    const cal = openCalendar();
    expect(cal.getByRole('heading').textContent).toBe('Novembre 2026');
    expect(day(cal, '2026-11-24')!.getAttribute('aria-label')).toBe('Mardi 24 novembre, cours');
    expect(day(cal, '2026-11-25')!.getAttribute('aria-label')).toBe('Mercredi 25 novembre');
    expect(['2026-11-20', '2026-11-23', '2026-11-28', '2026-11-29', '2026-11-30'].filter((d) => !day(cal, d)!.disabled)).toEqual(['2026-11-23', '2026-11-28']);
    fireEvent.click(cal.getByRole('button', { name: 'Mois suivant' }));
    expect(cal.getByRole('heading').textContent).toBe('Décembre 2026');
    expect(day(cal, '2026-12-11')!.getAttribute('aria-label')).toBe('Vendredi 11 décembre'); // only a cancelled course
  });

  it('calendar_stops_at_the_first_and_last_published_months', () => {
    render(<Day {...props} />);
    const cal = openCalendar();
    const arrow = (name: string) => cal.getByRole('button', { name });
    const blocked = () => ['Mois précédent', 'Mois suivant'].map((n) => arrow(n).getAttribute('aria-disabled')); // not `disabled`: it would drop the focus
    expect(blocked()).toEqual(['true', 'false']);
    fireEvent.click(arrow('Mois suivant'));
    expect(blocked()).toEqual(['false', 'true']);
    fireEvent.click(arrow('Mois suivant'));
    expect(cal.getByRole('heading').textContent).toBe('Décembre 2026');
  });

  it('calendar_goes_back_to_today_during_holidays', () => {
    render(<Day {...props} now={new Date('2026-11-18T10:00:00Z')} schedule={{ ...ready, snapshot: { ...snap, weeks: ['2026-12-07'] } }} />);
    pick('2026-12-08');
    const cal = openCalendar();
    const back = cal.getByRole('button', { name: 'Mois précédent' }) as HTMLButtonElement;
    expect([back.disabled, back.getAttribute('aria-disabled')]).toEqual([false, 'false']); // jsdom fires clicks on disabled buttons
    fireEvent.click(back);
    expect(['2026-11-17', '2026-11-18'].map((d) => day(cal, d)!.disabled)).toEqual([true, false]);
    fireEvent.click(day(cal, '2026-11-18')!);
    expect(screen.getByText('Mercredi 18 novembre')).toBeTruthy();
  });

  it('calendar_reaches_a_month_far_ahead', () => {
    const far = { ...snap, weeks: [...WEEKS, '2027-04-12'], courses: [...snap.courses, c('2027-04-13', 'Anatomie')] };
    render(<Day {...props} schedule={{ ...ready, snapshot: far }} />);
    pick('2027-04-13');
    expect(screen.getByText('Anatomie')).toBeTruthy();
  });

  it('sunday_is_selectable_only_when_it_is_today', () => {
    render(<Day {...props} now={new Date('2026-11-29T10:00:00Z')} />);
    expect(selected()).toBe('Dimanche 29 novembre');
    pick('2026-11-30');
    const cal = openCalendar();
    expect(day(cal, '2026-11-29')!.disabled).toBe(false); // way back to today
    fireEvent.click(cal.getByRole('button', { name: 'Mois suivant' }));
    expect(day(cal, '2026-12-06')!.disabled).toBe(true);
  });

  it('swiping_on_the_calendar_does_not_reach_the_page_below', () => {
    const below = vi.fn();
    render(<div onTouchStart={below} onTouchEnd={below}><Day {...props} /></div>);
    openCalendar();
    const el = screen.getByRole('dialog');
    fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 500 }] });
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 50, clientY: 500 }] });
    expect(below).not.toHaveBeenCalled(); // else it would change tab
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
    expect(selected()).toBe('Mardi 8 décembre, cours'); // reopens on the picked day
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
    pick('2026-12-09'); // same date again still scrolls
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('week_view_resumed_the_next_day_selects_today', () => {
    Element.prototype.scrollIntoView = vi.fn();
    const { rerender } = render(<Week {...props} />);
    rerender(<Week {...props} now={new Date('2026-11-24T08:40:00Z')} />);
    expect(selected()).toBe('Mardi 24 novembre, cours');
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
    expect(selected()).toBe('Mardi 8 décembre, cours');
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
  const NO_MORE = "Pas d'autre semaine connue pour l'instant. L'app vérifie chaque matin."; // true too when the school has just published
  const PAST = "L'app n'affiche pas les semaines passées.";
  const withWeeks = (weeks: string[]): Schedule => ({ ...ready, snapshot: { ...snap, weeks } });
  const status = () => screen.getByRole('status').textContent;
  const arrow = (name: string) => screen.getByRole('button', { name });

  it('a_blocked_arrow_says_why', () => {
    render(<Week {...props} schedule={withWeeks(['2026-11-23'])} />);
    expect(status()).toBe('');
    fireEvent.click(arrow('Semaine suivante'));
    expect(status()).toBe(NO_MORE);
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
    render(<Week {...props} />);
    expect(screen.queryByText(NO_MORE)).toBeNull();
    pick('2026-12-14');
    expect(screen.getByText(NO_MORE)).toBeTruthy();
  });

  it('before_a_first_week_still_to_come_nothing_is_published', () => {
    render(<Week {...props} schedule={withWeeks(['2026-12-07', '2026-12-14'])} />);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe("L'école n'a rien publié avant cette semaine.");
  });

  it('the_reason_goes_away_the_next_day', () => {
    const { rerender } = render(<Week {...props} />);
    fireEvent.click(arrow('Semaine précédente'));
    expect(status()).toBe(PAST);
    rerender(<Week {...props} now={new Date('2026-11-24T08:40:00Z')} />);
    expect(status()).toBe('');
  });
});
