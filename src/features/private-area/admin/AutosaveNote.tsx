import { useMessages } from '../../../i18n';
import { adminMessages } from '../messages/admin';
import type { AutosaveStatus } from './useAutosave';
import styles from './admin.module.css';

/** How an autosaved field is doing: "Saving…", "Saved ✓", or why it is not saved. */
export function AutosaveNote({ status, empty }: { status: AutosaveStatus; empty: string }) {
  const t = useMessages(adminMessages).common;
  const text =
    status === 'saving'
      ? t.saving
      : status === 'saved'
        ? t.saved
        : status === 'error'
          ? t.notSaved
          : status === 'empty'
            ? empty
            : '';
  return (
    <span
      role="status"
      className={`${styles.autosave} ${status === 'error' || status === 'empty' ? styles.autosaveProblem : ''}`}
    >
      {text}
    </span>
  );
}
