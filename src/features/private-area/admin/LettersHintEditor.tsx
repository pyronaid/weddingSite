import { useCallback, useId, useState } from 'react';
import formStyles from '../../../components/Form/Form.module.css';
import { useMessages } from '../../../i18n';
import { toAdminError, type AdminRepository } from '../../../services/admin';
import type { Suit } from '../../../services/game';
import { adminMessages } from '../messages/admin';
import { useAdminRepository } from './AdminRepositoryContext';
import { AutosaveNote } from './AutosaveNote';
import { useAdminQuery } from './useAdminQuery';
import { useAutosave } from './useAutosave';
import styles from './admin.module.css';

/**
 * The hint guests see under the secret phrase of a suit once they have all
 * its letters (hearts, diamonds, clubs). Saved as it is typed; empty: none.
 */
export function LettersHintEditor({ suit, suitName }: { suit: Suit; suitName: string }) {
  const t = useMessages(adminMessages).lettersHint;
  const load = useCallback((repository: AdminRepository) => repository.getLettersHint(suit), [suit]);
  const hint = useAdminQuery(load);

  return (
    <section className={styles.panel} aria-labelledby={`letters-hint-${suit}`}>
      <h4 id={`letters-hint-${suit}`} className={styles.panelTitle}>
        {t.title}
      </h4>
      <p className={styles.hint}>{t.help}</p>
      {hint.status === 'loading' && <p className={styles.hint}>…</p>}
      {hint.status === 'error' && (
        <p role="alert" className={`${formStyles.notice} ${formStyles.noticeError}`}>
          {hint.error.message}{' '}
          <button type="button" className={formStyles.textButton} onClick={hint.retry}>
            ↻
          </button>
        </p>
      )}
      {/* Mounted once loaded: the field starts from the stored text. */}
      {hint.status === 'success' && <HintField suit={suit} suitName={suitName} stored={hint.data} />}
    </section>
  );
}

function HintField({ suit, suitName, stored }: { suit: Suit; suitName: string; stored: string }) {
  const t = useMessages(adminMessages).lettersHint;
  const repository = useAdminRepository();
  const id = useId();
  const [saved, setSaved] = useState(stored);
  const [error, setError] = useState<string | null>(null);
  const text = useAutosave(
    saved,
    async (value) => {
      setError(null);
      try {
        setSaved(await repository.setLettersHint(suit, value));
        return true;
      } catch (reason) {
        const failure = toAdminError(reason);
        setError(Object.values(failure.fieldErrors)[0] ?? failure.message);
        return false;
      }
    },
    { allowEmpty: true },
  );

  return (
    <div className={formStyles.field}>
      <label htmlFor={id} className="visually-hidden">
        {t.label(suitName)}
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={500}
        placeholder={t.placeholder}
        value={text.value}
        onChange={(event) => text.onChange(event.target.value)}
        onBlur={text.onBlur}
      />
      <AutosaveNote status={text.status} empty="" />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
