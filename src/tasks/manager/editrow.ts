/**
 * Editing a task's text in its row: the row turns into a one-line field with
 * the line as written after the checkbox. Enter or leaving the field saves,
 * Escape cancels; either way the row comes back, and `done` gets the text to
 * save, or undefined.
 */
export function editRow(row: HTMLElement, body: string, done: (text: string | undefined) => void): void {
    const shown = Array.from(row.children) as HTMLElement[];
    for (const child of shown) child.hide();
    row.addClass('is-editing');

    const input = row.createEl('input', {
        cls: 'ronald-task-manager-edit',
        type: 'text',
        attr: { 'aria-label': 'Task text' },
    });
    input.value = body;

    let finished = false;
    const finish = (text: string | undefined) => {
        if (finished) return;
        finished = true;
        input.remove();
        for (const child of shown) child.show();
        row.removeClass('is-editing');
        done(text);
    };

    input.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            finish(input.value);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            finish(undefined);
        }
    });
    input.addEventListener('blur', () => finish(input.value));
    // Clicks in the field stay there, not on the row behind it.
    input.addEventListener('click', (event) => event.stopPropagation());
    input.addEventListener('dblclick', (event) => event.stopPropagation());

    input.focus();
    input.setSelectionRange(body.length, body.length);
}
