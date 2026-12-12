/**
 * A dead key that was a shortcut: on macOS Option+E (also Option+U, I, N, `)
 * types nothing yet but starts an accent for the next letter, so Option+E
 * then "a" gives "á". Cancelling the keydown doesn't stop that: macOS starts
 * the accent as a composition in the focused field all the same.
 *
 * Call this when a modal's shortcut has handled `event`. When the key was a
 * dead key typed in a text field, the composition it starts is ended at once
 * by taking the focus off the field and giving it back, which also clears
 * the accent waiting for the next letter, and the field gets the text and
 * selection it had before the key. `restored` runs after that, for a field
 * whose content the modal reacts to (the search field reruns the search).
 */
export function cancelDeadKey(event: KeyboardEvent, restored?: () => void): void {
    if (event.key !== 'Dead') return;
    const field = activeDocument.activeElement;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;

    const { value, selectionStart, selectionEnd } = field;
    const restore = () => {
        field.blur();
        field.focus();
        field.value = value;
        field.setSelectionRange(selectionStart, selectionEnd);
        restored?.();
    };
    // The composition starts after the keydown; give up on it when none came.
    const onStart = () => window.setTimeout(restore, 0);
    field.addEventListener('compositionstart', onStart, { once: true });
    window.setTimeout(() => field.removeEventListener('compositionstart', onStart), 500);
}
