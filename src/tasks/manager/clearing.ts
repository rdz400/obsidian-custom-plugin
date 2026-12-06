import type { KeyedTask } from './cards';
import { inLater, type Later } from './later';

/**
 * Clearing today with `c` (to overview) and `b` (to today's Later): which
 * tasks the keys act on. commands.ts reads the notes and moves them through
 * movetasks.ts; moves.ts leaves finished hierarchies (`c`) and tasks already
 * in Later (`b`) where they are, as found in the note when writing.
 */

/** Where `c` and `b` send today's tasks. */
export type ClearTo = 'overview' | 'later';

/** The tasks `c` or `b` acts on, and how many selected tasks are in other notes. */
export interface ClearTargets {
    targets: KeyedTask[];
    /** Selected tasks outside today, left alone. */
    elsewhere: number;
}

/**
 * The tasks `c` and `b` act on, in list order.
 *
 * With a selection (`selected`, in list order, hidden ones included): the
 * selected tasks in today, the note at `todayPath`; the others are counted
 * and left alone. Without one: every task in `visible` (the list as drawn,
 * after the query, the chips and the heading filter) that is in today, open,
 * and not in `later`, today's Later as the view last read it.
 */
export function clearTargets(
    selected: readonly KeyedTask[],
    visible: readonly KeyedTask[],
    todayPath: string,
    later: Later | undefined,
): ClearTargets {
    const inToday = ({ task }: KeyedTask) => task.file.path === todayPath;
    if (selected.length > 0) {
        const targets = selected.filter(inToday);
        return { targets, elsewhere: selected.length - targets.length };
    }
    const targets = visible.filter(
        (keyed) => inToday(keyed) && !keyed.task.done && !inLater(later, keyed.task.line),
    );
    return { targets, elsewhere: 0 };
}
