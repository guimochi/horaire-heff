import { useRef, useState } from 'preact/hooks';
import { addDays, mondayOf, MONTHS } from '../../shared/time';
import type { Snapshot } from '../../shared/types';
import { cap, longDate } from '../model';
import { Icon } from './Icon';

/** Calendar button opening a month grid: a dot on the days with courses, unpublished days disabled.
 * Not a date input: the iPhone's calendar ignores min/max, lets every day be tapped and shows no dots. */
export function DatePick({ s, value, today, onPick }: { s: Snapshot; value: string; today: string; onPick: (date: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState<string | null>(null); // YYYY-MM on screen; null = closed
  const turn = (n: number) => setMonth(new Date(Date.UTC(+month!.slice(0, 4), +month!.slice(5) - 1 + n, 1)).toISOString().slice(0, 7));
  const days: string[] = [];
  if (month) for (let d = mondayOf(`${month}-01`); d.slice(0, 7) <= month; d = addDays(d, 1)) days.push(d);
  // Reachable months: the published weeks, and today's even during holidays.
  const months = [...s.weeks.flatMap((w) => [w, addDays(w, 5)]), today].map((d) => d.slice(0, 7)).sort();
  const isFirst = !!month && month <= months[0], isLast = !!month && month >= months[months.length - 1];
  const withCourse = new Set(s.courses.filter((c) => !c.cancelled).map((c) => c.date));
  const stop = (e: Event) => e.stopPropagation(); // a swipe here must not change tab or add a week behind
  return (
    <>
      <button type="button" class="icon-btn" aria-label="Aller à une date" aria-haspopup="dialog"
        onClick={() => { setMonth(value.slice(0, 7)); dialog.current!.showModal(); }}>
        <Icon name="day" size={21} width={1.8} />
      </button>
      <dialog ref={dialog} class="cal" aria-label="Calendrier" onClose={() => setMonth(null)} onTouchStart={stop} onTouchEnd={stop}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); /* tap beside the card */ }}>
        {month && (
          <div class="cal-card">
            <div class="week-nav">
              <button type="button" class="icon-btn" aria-label="Mois précédent" aria-disabled={isFirst} onClick={() => { if (!isFirst) turn(-1); }}>
                <Icon name="prev" size={20} width={2} />
              </button>
              <h2 aria-live="polite">{cap(MONTHS[+month.slice(5) - 1])} {month.slice(0, 4)}</h2>
              <button type="button" class="icon-btn" aria-label="Mois suivant" aria-disabled={isLast} onClick={() => { if (!isLast) turn(1); }}>
                <Icon name="next" size={20} width={2} />
              </button>
            </div>
            <div class="cal-grid">
              {['lu', 'ma', 'me', 'je', 've', 'sa', 'di'].map((d) => <span key={d} class="cal-wd" aria-hidden="true">{d}</span>)}
              {days.map((d) => (d.slice(0, 7) < month ? <span key={d} /> : (
                <button key={d} type="button" aria-label={longDate(d) + (withCourse.has(d) ? ', cours' : '')}
                  aria-pressed={d === value} aria-current={d === today ? 'date' : undefined}
                  // Today stays open whatever the day, to come back to it; other Sundays never have courses.
                  disabled={d !== today && (!s.weeks.includes(mondayOf(d)) || d === addDays(mondayOf(d), 6))}
                  onClick={() => { onPick(d); dialog.current!.close(); }}>
                  {+d.slice(8)}{withCourse.has(d) && <span class="cal-dot" aria-hidden="true" />}
                </button>
              )))}
            </div>
            <p class="cal-legend"><span class="cal-dot" aria-hidden="true" /> jour avec cours · en gris : non disponible</p>
            <button type="button" class="btn-link" onClick={() => dialog.current!.close()}>Fermer</button>
          </div>
        )}
      </dialog>
    </>
  );
}
