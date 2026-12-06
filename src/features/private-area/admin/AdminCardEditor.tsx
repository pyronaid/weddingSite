import { useId, useRef, useState } from 'react';
import formStyles from '../../../components/Form/Form.module.css';
import { toAdminError, type AdminCard } from '../../../services/admin';
import { useMessages } from '../../../i18n';
import { cardImageUrl, cardName, hasLetters, isFaceCard } from '../../../services/game';
import { adminMessages } from '../messages/admin';
import { useAdminRepository } from './AdminRepositoryContext';
import { AutosaveNote } from './AutosaveNote';
import { QuestionsEditor } from './QuestionsEditor';
import { ScenesEditor } from './ScenesEditor';
import { useAutosave } from './useAutosave';
import styles from './admin.module.css';

interface AdminCardEditorProps {
  card: AdminCard;
  /** After every change saved on the server, with the whole updated card. */
  onChange?: (card: AdminCard) => void;
  /** The small image and the name; off where the page already shows them. */
  showHeader?: boolean;
}

/** The fields of a card saved by themselves. */
type CardField = 'letter' | 'riddle' | 'solution';

/**
 * Edits one card: letter (Ace..10), riddle and solution (clubs), scenes
 * (numbered hearts), quiz (diamonds). Every text saves itself once the typing
 * stops or the field is left (useAutosave), one field at a time.
 */
export function AdminCardEditor({ card: initial, onChange, showHeader = true }: AdminCardEditorProps) {
  const repository = useAdminRepository();
  const uid = useId();
  const [card, setCard] = useState(initial);
  // The latest card, also changed by the scenes and questions editors.
  const latest = useRef(initial);
  const change = (fields: Partial<AdminCard>) => {
    latest.current = { ...latest.current, ...fields };
    setCard(latest.current);
    onChange?.(latest.current);
  };
  // The server's complaint about each field, shown next to it until it is edited.
  const [errors, setErrors] = useState<Partial<Record<CardField, string>>>({});
  const [error, setError] = useState<string | null>(null);

  const face = isFaceCard(card.rank);
  // Spades have no letters ("guess who"): nothing to set per card.
  const withLetter = !face && hasLetters(card.suit);
  const hasRiddle = card.riddle !== undefined;
  const messages = useMessages(adminMessages);
  const t = messages.card;
  const name = cardName(card.rank, card.suit);
  const editable = withLetter || hasRiddle;

  /**
   * Saves one field. Only that field is taken from the answer: the saves of
   * the fields run side by side, and an older answer must not bring back the
   * previous value of another field.
   */
  const save = (field: CardField) => async (value: string) => {
    setError(null);
    try {
      const updated = await repository.updateCard(latest.current.id, { [field]: value });
      change({ [field]: updated[field] });
      return true;
    } catch (reason) {
      const failure = toAdminError(reason);
      const message = failure.fieldErrors[field];
      if (message) setErrors((all) => ({ ...all, [field]: message }));
      else setError(failure.message);
      return false;
    }
  };
  const letter = useAutosave(card.letter, save('letter'));
  const riddle = useAutosave(card.riddle ?? '', save('riddle'));
  const solution = useAutosave(card.solution ?? '', save('solution'));

  /** Editing a field clears its error. */
  const edit = (field: CardField, autosave: ReturnType<typeof useAutosave>) => (value: string) => {
    autosave.onChange(value);
    setErrors(({ [field]: _cleared, ...rest }) => rest);
  };
  const fieldError = (field: CardField) => errors[field];

  return (
    <article
      className={styles.editor}
      aria-labelledby={showHeader ? `${uid}-title` : undefined}
      aria-label={showHeader ? undefined : name}
    >
      {showHeader && (
        <header className={styles.editorHeader}>
          <img src={cardImageUrl(card.suit, card.rank)} alt="" width={40} height={56} />
          <h3 id={`${uid}-title`}>{name}</h3>
          {hasRiddle && !card.solution && <span className={styles.badge}>{t.noSolution}</span>}
        </header>
      )}

      {editable ? (
        <div className={styles.fields}>
          <p className={styles.hint}>{t.autosaved}</p>
          {withLetter && (
            <div className={`${formStyles.field} ${styles.letterField}`}>
              <label htmlFor={`${uid}-letter`}>{t.letter}</label>
              <input
                id={`${uid}-letter`}
                value={letter.value}
                maxLength={1}
                autoComplete="off"
                autoCapitalize="characters"
                aria-invalid={!!fieldError('letter')}
                onChange={(event) => edit('letter', letter)(event.target.value.toUpperCase())}
                onBlur={letter.onBlur}
              />
              <AutosaveNote status={letter.status} empty={messages.common.emptyNotSaved} />
              {fieldError('letter') && <span className={formStyles.error}>{fieldError('letter')}</span>}
            </div>
          )}

          {hasRiddle && (
            <>
              <div className={formStyles.field}>
                <label htmlFor={`${uid}-riddle`}>{t.riddle}</label>
                <textarea
                  id={`${uid}-riddle`}
                  rows={3}
                  maxLength={2000}
                  value={riddle.value}
                  aria-invalid={!!fieldError('riddle')}
                  onChange={(event) => edit('riddle', riddle)(event.target.value)}
                  onBlur={riddle.onBlur}
                />
                <AutosaveNote status={riddle.status} empty={messages.common.emptyNotSaved} />
                {fieldError('riddle') && <span className={formStyles.error}>{fieldError('riddle')}</span>}
              </div>
              <div className={formStyles.field}>
                <label htmlFor={`${uid}-solution`}>{t.solution}</label>
                <input
                  id={`${uid}-solution`}
                  value={solution.value}
                  maxLength={24}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={!!fieldError('solution')}
                  aria-describedby={`${uid}-solution-hint`}
                  onChange={(event) => edit('solution', solution)(event.target.value)}
                  onBlur={solution.onBlur}
                />
                <AutosaveNote status={solution.status} empty={messages.common.emptyNotSaved} />
                <span id={`${uid}-solution-hint`} className={formStyles.hint}>
                  {t.solutionHint}
                </span>
                {fieldError('solution') && <span className={formStyles.error}>{fieldError('solution')}</span>}
              </div>
            </>
          )}

          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </div>
      ) : (
        <p className={styles.note}>
          {card.suit === 'hearts' ? t.inPersonScene : t.noLetter}
        </p>
      )}

      {card.scenes && (
        <ScenesEditor cardId={card.id} cardName={name} scenes={card.scenes} onChange={(scenes) => change({ scenes })} />
      )}
      {card.questions && (
        <QuestionsEditor
          cardId={card.id}
          cardName={name}
          questions={card.questions}
          inPerson={face}
          onChange={(questions) => change({ questions })}
        />
      )}
    </article>
  );
}
