import { addDays } from '../../shared/time';
import { longDate, weekRange } from '../model';
import { Icon } from './Icon';

/** Calendar button over an invisible native list of the viewable days (Monday–Saturday of each published week, and today if it is a Sunday).
 * Not a date input: the iPhone's calendar ignores min/max and lets every day be tapped. */
export function DatePick({ weeks, value, today, onPick }: { weeks: string[]; value: string; today: string; onPick: (date: string) => void }) {
  return (
    <span class="icon-btn date-pick">
      <Icon name="day" size={21} width={1.8} />
      <select aria-label="Aller à une date" value={value} onInput={(e) => onPick(e.currentTarget.value)}
        // Nothing selected while it opens: browsers send no event for the option already selected. Closed without a choice: put back.
        onPointerDown={(e) => { e.currentTarget.selectedIndex = -1; }} onBlur={(e) => { e.currentTarget.value = value; }}>
        {weeks.map((w) => (
          <optgroup key={w} label={weekRange(w)}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => addDays(w, i)).filter((d, i) => i < 6 || d === today).map((d) => <option key={d} value={d}>{longDate(d)}</option>)}
          </optgroup>
        ))}
      </select>
    </span>
  );
}
