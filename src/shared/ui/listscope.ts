import { type App, type Modifier, Scope } from 'obsidian';

/** Whether a text field has the focus, where keys type rather than act. */
export function inTextField(): HTMLElement | null {
    const active = activeDocument.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
        ? active
        : null;
}

/** A list view's keys, and the two ways to bind one. */
export interface ListScope {
    scope: Scope;
    /** A key that acts in the list, and types in a text field. */
    bind: (modifiers: Modifier[], key: string, action: () => void) => void;
    /**
     * A key that also leaves the search field for the list (↓, Enter,
     * Escape); `alsoThere` says whether it then acts in the list too.
     */
    leaving: (modifiers: Modifier[], key: string, action: () => void, alsoThere?: boolean) => void;
    /**
     * A key by the character it types (`#`, `?`), so with whatever Shift or
     * Alt the layout needs for it; never with Mod, Ctrl or Meta, which leave
     * the app its chords. It types in a text field.
     */
    typed: (char: string, action: () => void) => void;
}

/**
 * The keys of a list view with a search field above it (the task manager,
 * the project manager), active while the view has the focus.
 *
 * In a text field every key types, except that in the search field the keys
 * bound with `leaving` move the focus to the list (`focusList`). A handler
 * returning true lets a key through to the field; false means it was handled.
 */
export function listScope(app: App, search: HTMLInputElement, focusList: () => void): ListScope {
    const scope = new Scope(app.scope);
    return {
        scope,
        bind: (modifiers, key, action) => {
            scope.register(modifiers, key, () => {
                if (inTextField()) return true;
                action();
                return false;
            });
        },
        leaving: (modifiers, key, action, alsoThere = false) => {
            scope.register(modifiers, key, () => {
                const field = inTextField();
                if (field && field !== search) return true;
                if (field === search) focusList();
                if (!field || alsoThere) action();
                return false;
            });
        },
        typed: (char, action) => {
            scope.register(null, char, (event) => {
                if (inTextField() || event.metaKey || event.ctrlKey) return true;
                action();
                return false;
            });
        },
    };
}
