import { takeByDestination, type TaskCache } from './reorder';

/**
 * The tasks left over in today at the end of the day: every task hierarchy
 * that isn't finished, for "Move open tasks to overview".
 */

/**
 * `text`, the today note, without its open task hierarchies; `taken`, those
 * hierarchies in note order, as they were; `moved`, how many there are. A
 * hierarchy whose task and checkboxes are all finished stays, for "klaar",
 * and so does everything that isn't a task hierarchy.
 */
export function takeLeftovers(text: string, cache: TaskCache): { text: string; taken: string; moved: number } {
    const result = takeByDestination(text, cache, (_tags, finished) => (finished ? undefined : true));
    const leftovers = result.taken.get(true);
    if (!leftovers) return { text, taken: '', moved: 0 };
    return { text: result.text, taken: leftovers.text, moved: leftovers.moved };
}
