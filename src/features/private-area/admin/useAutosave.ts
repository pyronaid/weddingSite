import { useCallback, useEffect, useRef, useState } from 'react';

/** Wait this long after the last keystroke before saving. */
export const AUTOSAVE_DELAY_MS = 800;

/**
 * - idle: nothing typed since the last save;
 * - pending: typed, waiting for the typing to stop;
 * - saving / saved / error: the last save;
 * - empty: the text was emptied, which is not saved (unless `allowEmpty`).
 */
export type AutosaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'empty';

/**
 * A text saved by itself: `delayMs` after the typing stops, or at once when
 * the field is left (`onBlur`). Saves go out one at a time, in order, so a
 * slow answer can never bring back older text; text typed while a save is on
 * its way is saved next. A change still waiting when the field goes away
 * (e.g. the page is left) is saved then.
 *
 * `saved`: the text as stored. `save`: stores the trimmed text, resolving
 * with whether it worked (the caller shows the error and updates `saved`).
 * `allowEmpty`: an empty text is a value too (e.g. "no hint").
 */
export function useAutosave(
  saved: string,
  save: (text: string) => Promise<boolean>,
  { delayMs = AUTOSAVE_DELAY_MS, allowEmpty = false }: { delayMs?: number; allowEmpty?: boolean } = {},
) {
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  // For the timers and the queue: always the latest props.
  const latest = useRef({ saved, save });
  useEffect(() => {
    latest.current = { saved, save };
  });
  /** What was typed and not saved yet (null: nothing). */
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const value = pending.current;
      if (value === null) return;
      const text = value.trim();
      if (!text && !allowEmpty) {
        setStatus('empty');
        return;
      }
      const done = () => {
        // Only if nothing newer was typed meanwhile (that one is saved next).
        if (pending.current !== value) return false;
        pending.current = null;
        setDraft(null);
        return true;
      };
      if (text === latest.current.saved.trim()) {
        if (done()) setStatus('idle');
        return;
      }
      setStatus('saving');
      if (!(await latest.current.save(text))) {
        setStatus('error');
        return;
      }
      if (done()) setStatus('saved');
    });
    return queue.current;
  }, [allowEmpty]);

  const onChange = useCallback(
    (value: string) => {
      pending.current = value;
      setDraft(value);
      setStatus(value.trim() || allowEmpty ? 'pending' : 'empty');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delayMs);
    },
    [flush, delayMs, allowEmpty],
  );

  // Leaving with a change still waiting: save it now.
  useEffect(
    () => () => {
      if (pending.current !== null) void flush();
    },
    [flush],
  );

  return {
    /** What the field shows. */
    value: draft ?? saved,
    onChange,
    /** Leaving the field saves at once. */
    onBlur: () => void flush(),
    status,
  };
}
