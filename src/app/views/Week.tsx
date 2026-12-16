import { Fragment } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { mondayOf } from '../../shared/time';
import type { Change } from '../../shared/types';
import type { Schedule } from '../data';
import { defaultWeek, emptyDaysText, hasWeekAhead, keepPick, tags, today, weekModel, weekRange, weekTitle } from '../model';
import { promoLabel } from '../store';
import { DatePick } from '../components/DatePick';
import { Icon } from '../components/Icon';
import { Calm, StaleBanner, Updated } from '../components/Status';

// Not "not published": the school may have opened more weeks since the last morning read.
const END = "Pas d'autre semaine connue pour l'instant. L'app vérifie chaque matin.";

export function Week({ promo, schedule, changes, now, retry }: {
  promo: string; schedule: Schedule; changes: Change[] | null; now: Date; retry: () => void;
}) {
  // A week picked on an earlier calendar day is dropped: resumed the next day, the view shows the current week.
  // `more` = following weeks shown below the picked one; picking a week not on screen starts again from that week alone.
  const [picked, setPicked] = useState<{ value: { monday: string; more: number }; on: string } | null>(null);
  const kept = keepPick(picked, now);
  // Arrow tapped with no week on that side: the reason shows under the title until another week is shown or the day ends.
  const [tapped, setTapped] = useState<{ value: 'prev' | 'next'; on: string } | null>(null);
  const blocked = keepPick(tapped, now);
  const show = (monday: string, more = 0) => { setTapped(null); setPicked({ value: { monday, more }, on: today(now) }); };
  const s = schedule.state === 'ready' && hasWeekAhead(schedule.snapshot, now) ? schedule.snapshot : null;
  // Arrows stay inside the published weeks.
  const monday = s ? (kept && s.weeks.includes(kept.monday) ? kept.monday : defaultWeek(s, now)) : null;
  const i = s && monday ? s.weeks.indexOf(monday) : -1;
  const prev = s && i > 0 ? s.weeks[i - 1] : null;
  const next = s && i >= 0 && i < s.weeks.length - 1 ? s.weeks[i + 1] : null;
  const shown = s && monday ? s.weeks.slice(i, i + 1 + (kept?.monday === monday ? kept.more : 0)) : [];
  const addWeek = s && monday && i + shown.length < s.weeks.length ? () => show(monday, shown.length) : null;
  // Start of a one-finger touch made with the page already at the bottom: only a second swipe adds a week, not the one that got there.
  const pull = useRef<{ x: number; y: number } | null>(null);
  // A picked date scrolls its day (or the next day with courses) to the top, again when the same date is picked twice.
  // No later day with courses: the last one, so the page stays filled (the browser stops at the bottom).
  // Layout effects: the scroll lands before the first paint, not during the slide-in.
  const [jump, setJump] = useState<{ value: string; on: string } | null>(null);
  const jumped = keepPick(jump, now);
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!jump) return;
    const days = [...(main.current?.querySelectorAll<HTMLElement>('.week-day') ?? [])];
    (days.find((el) => el.dataset.date! >= jump.value) ?? days[days.length - 1])?.scrollIntoView({ block: 'start' });
  }, [jump]);
  const t = today(now);
  // Arriving on the tab (it remounts each visit): once the week has loaded, jump to today if this is its week.
  const arrived = useRef(false);
  useLayoutEffect(() => {
    if (arrived.current || !monday) return;
    arrived.current = true;
    if (monday === mondayOf(t)) setJump({ value: t, on: t });
  }, [!!monday]);
  // Added with the button: focus moves to the new week's title, as the week lands before the button and the last one removes it.
  const byButton = useRef(false);
  useLayoutEffect(() => {
    if (!byButton.current) return;
    byButton.current = false;
    [...(main.current?.querySelectorAll<HTMLElement>('.week-title h2') ?? [])].pop()?.focus();
  }, [shown.length]);

  return (
    <div class="view"
      onTouchStart={(e) => {
        const el = e.currentTarget, t = e.touches[0];
        pull.current = e.touches.length === 1 && el.scrollHeight - el.scrollTop - el.clientHeight < 2 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = pull.current, t = e.changedTouches[0];
        pull.current = null;
        if (start && start.y - t.clientY >= 60 && start.y - t.clientY > Math.abs(t.clientX - start.x)) addWeek?.();
      }}>
      <header class="view-head week-head">
        <div class="head-row">
          <span class="promo-pill">{promoLabel(promo)}</span>
          {s && monday && <DatePick s={s} today={t} value={jumped && shown.includes(mondayOf(jumped)) ? jumped : mondayOf(t) === monday ? t : monday}
            onPick={(d) => { if (!shown.includes(mondayOf(d))) show(mondayOf(d)); else show(monday, shown.length - 1); setJump({ value: d, on: t }); }} />}
        </div>
        {monday && (
          <div class="week-nav">
            <button type="button" class="icon-btn" aria-label="Semaine précédente" aria-disabled={!prev} onClick={() => (prev ? show(prev) : setTapped({ value: 'prev', on: t }))}>
              <Icon name="prev" size={20} width={2} />
            </button>
            <div class="week-title">
              <h1>{weekTitle(monday, now)}</h1>
              <p>{weekRange(monday)}</p>
              <p role="status">{blocked === 'prev' && !prev ? (monday > mondayOf(t) ? "L'école n'a rien publié avant cette semaine." : "L'app n'affiche pas les semaines passées.")
                : blocked === 'next' && !next ? END : ''}</p>
            </div>
            <button type="button" class="icon-btn" aria-label="Semaine suivante" aria-disabled={!next} onClick={() => (next ? show(next) : setTapped({ value: 'next', on: t }))}>
              <Icon name="next" size={20} width={2} />
            </button>
          </div>
        )}
        {!monday && <h1 class="h-big">Semaine</h1>}
      </header>

      <main class="view-main week-main" ref={main}>
        {schedule.state === 'loading' && <Calm kind="loading" />}
        {schedule.state === 'pending' && <Calm kind="pending" />}
        {(schedule.state === 'offline' || schedule.state === 'error') && <Calm kind={schedule.state} retry={retry} />}
        {schedule.state === 'ready' && !s && (
          <>
            <StaleBanner s={schedule.snapshot} lastSuccess={schedule.lastSuccess} now={now} />
            <Calm kind="noweeks" />
            <Updated s={schedule.snapshot} lastSuccess={schedule.lastSuccess} now={now} />
          </>
        )}
        {schedule.state === 'ready' && s && (
          <>
            <StaleBanner s={schedule.snapshot} lastSuccess={schedule.lastSuccess} now={now} />
            {shown.map((w) => {
              const m = weekModel(s, changes ?? [], w, now), DayHead = w === monday ? 'h2' : 'h3';
              return (
                <Fragment key={w}>
                  {w !== monday && <div class="week-title"><h2 tabIndex={-1}>{weekTitle(w, now)}</h2><p>{weekRange(w)}</p></div>}
                  {m.days.map((d) => (
                    <section key={d.date} class="week-day" data-date={d.date}>
                      <DayHead class={d.isToday ? 'is-today' : ''}>{d.label}</DayHead>
                      <div class="week-rows">
                        {d.items.map((it) => {
                          if (it.kind !== 'course') return null;
                          const c = it.course, t = tags(it), off = it.status === 'annule';
                          return (
                            <div key={`${c.start}|${c.subject}|${c.group}${it.ghost ? '|ghost' : ''}`} class={`week-row${off ? ' is-annule' : ''}`}>
                              <span class={`week-time${t.includes('Horaire') ? ' is-modified' : ''}`}>{c.start}</span>
                              <div class="week-body">
                                <span class="week-subject">{c.subject}</span>
                                <span class="week-sub">
                                  {off ? c.room : <>jusqu'à {c.end}{c.room && ' · '}{c.room && (t.includes('Local') ? <strong>{c.room}</strong> : c.room)}</>}
                                </span>
                              </div>
                              {t.map((x) => <span key={x} class={`pill pill-sm ${x === 'Annulé' ? 'pill-cancelled' : 'pill-modified'}`}>{x}</span>)}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                  {m.emptyDays.length > 0 && <p class="empty-days">{emptyDaysText(m.emptyDays)}</p>}
                </Fragment>
              );
            })}
            {addWeek && <button type="button" class="btn-link" onClick={() => { byButton.current = true; addWeek(); }}>Afficher la semaine suivante</button>}
            {!addWeek && <p class="empty-days">{END}</p>}
            <Updated s={schedule.snapshot} lastSuccess={schedule.lastSuccess} now={now} />
          </>
        )}
      </main>
    </div>
  );
}
