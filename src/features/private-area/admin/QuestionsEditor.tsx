import { useId, useRef, useState, type FormEvent } from 'react';
import formStyles from '../../../components/Form/Form.module.css';
import { toAdminError, type AdminQuestion } from '../../../services/admin';
import { useMessages } from '../../../i18n';
import { adminMessages } from '../messages/admin';
import { useAdminRepository } from './AdminRepositoryContext';
import { AutosaveNote } from './AutosaveNote';
import { useAutosave } from './useAutosave';
import styles from './admin.module.css';

interface QuestionsEditorProps {
  cardId: string;
  cardName: string;
  questions: AdminQuestion[];
  /** Jack, Queen, King: asked in person, guests only see the number and A, B, C... */
  inPerson?: boolean;
  /** After every change saved on the server, with the whole new list. */
  onChange?: (questions: AdminQuestion[]) => void;
}

const LETTERS = 'ABCDEFGHIJ';

const emptyDraft = () => ({ text: '', answers: ['', '', ''], correct: 0 });

/**
 * The quiz questions of a diamonds card: questions, answers and the correct
 * one. Edits of the texts save themselves (useAutosave); adding a question or
 * an answer has its button, so nothing half-typed is created.
 */
export function QuestionsEditor({
  cardId,
  cardName,
  questions: initial,
  inPerson = false,
  onChange,
}: QuestionsEditorProps) {
  const repository = useAdminRepository();
  const t = useMessages(adminMessages).quiz;
  const [questions, setQuestions] = useState(initial);
  // The latest list, for the handlers: each change starts from the previous one.
  const latest = useRef(initial);
  const commit = (change: (list: AdminQuestion[]) => AdminQuestion[]) => {
    latest.current = change(latest.current);
    setQuestions(latest.current);
    onChange?.(latest.current);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Runs an operation that returns the updated question (or null when deleted). */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (reason) {
      const failure = toAdminError(reason);
      setError(Object.values(failure.fieldErrors)[0] ?? failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** An autosaved text: no "busy" (the buttons stay usable while typing); errors shown as usual. */
  const autosave = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
      return true;
    } catch (reason) {
      const failure = toAdminError(reason);
      setError(Object.values(failure.fieldErrors)[0] ?? failure.message);
      return false;
    }
  };

  /**
   * Still there: a change still waiting is saved when its field goes away,
   * which is also what happens when the question or the answer is deleted.
   */
  const exists = (questionId: string, answerId?: string) =>
    latest.current.some(
      (question) =>
        question.id === questionId && (answerId === undefined || question.answers.some((a) => a.id === answerId)),
    );

  const replace = (updated: AdminQuestion) =>
    commit((list) => list.map((question) => (question.id === updated.id ? updated : question)));

  return (
    <div className={styles.scenes}>
      <p className={styles.subTitle}>
        {t.title} <span className={styles.count}>({questions.length})</span>
      </p>
      {questions.length === 0 && <p className={styles.warning}>{t.none}</p>}
      {questions.length > 0 && <p className={styles.hint}>{t.autosaved}</p>}
      {inPerson && questions.length > 0 && (
        <p className={styles.hint}>
          {t.inPerson}
        </p>
      )}

      {questions.map((question, index) => (
        <QuestionItem
          key={question.id}
          question={question}
          label={t.question(index + 1, cardName)}
          number={inPerson ? index + 1 : undefined}
          busy={busy}
          onSaveText={(text) =>
            exists(question.id)
              ? autosave(async () => replace(await repository.updateQuestion(question.id, text)))
              : Promise.resolve(true)
          }
          onDelete={() =>
            run(async () => {
              await repository.deleteQuestion(question.id);
              commit((list) => list.filter((item) => item.id !== question.id));
            })
          }
          onMarkCorrect={(answerId) => run(async () => replace(await repository.updateAnswer(answerId, { correct: true })))}
          onSaveAnswer={(answerId, text) =>
            exists(question.id, answerId)
              ? autosave(async () => replace(await repository.updateAnswer(answerId, { text })))
              : Promise.resolve(true)
          }
          onDeleteAnswer={(answerId) => run(async () => replace(await repository.deleteAnswer(answerId)))}
          onAddAnswer={(text) => run(async () => replace(await repository.addAnswer(question.id, { text })))}
        />
      ))}

      <NewQuestionForm
        cardName={cardName}
        busy={busy}
        onAdd={(draft) =>
          run(async () => {
            const created = await repository.addQuestion(cardId, draft);
            commit((list) => [...list, created]);
          })
        }
      />

      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

interface QuestionItemProps {
  question: AdminQuestion;
  label: string;
  /** Shown for in-person questions, with the answer letters. */
  number?: number;
  busy: boolean;
  onSaveText: (text: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onMarkCorrect: (answerId: string) => Promise<boolean>;
  onSaveAnswer: (answerId: string, text: string) => Promise<boolean>;
  onDeleteAnswer: (answerId: string) => Promise<boolean>;
  onAddAnswer: (text: string) => Promise<boolean>;
}

function QuestionItem({ question, label, number, busy, ...actions }: QuestionItemProps) {
  const uid = useId();
  const [newAnswer, setNewAnswer] = useState('');
  const [confirming, setConfirming] = useState(false);
  const messages = useMessages(adminMessages);
  const t = messages.quiz;
  const text = useAutosave(question.text, actions.onSaveText);

  return (
    <fieldset className={styles.question}>
      {number !== undefined ? (
        <legend className={styles.questionNumber}>{t.number(number)}</legend>
      ) : (
        <legend className="visually-hidden">{label}</legend>
      )}
      <div className={styles.sceneRow}>
        <textarea
          aria-label={t.text(label)}
          rows={2}
          maxLength={500}
          value={text.value}
          onChange={(event) => text.onChange(event.target.value)}
          onBlur={text.onBlur}
        />
        <div className={styles.sceneActions}>
          {confirming ? (
            <button
              type="button"
              className={`${formStyles.textButton} ${styles.danger}`}
              disabled={busy}
              onClick={() => void actions.onDelete()}
            >
              {messages.common.confirmDelete}
            </button>
          ) : (
            <button
              type="button"
              className={formStyles.textButton}
              disabled={busy}
              onClick={() => setConfirming(true)}
              aria-label={t.deleteLabel(label)}
            >
              {t.deleteQuestion}
            </button>
          )}
        </div>
      </div>
      <AutosaveNote status={text.status} empty={t.emptyQuestion} />

      <ul className={styles.answers}>
        {question.answers.map((answer, index) => (
          <AnswerRow
            key={answer.id}
            answer={answer}
            index={index}
            label={label}
            letter={number !== undefined ? LETTERS[index] : undefined}
            group={`${uid}-correct`}
            busy={busy}
            deletable={!answer.correct && question.answers.length > 2}
            onMarkCorrect={() => void actions.onMarkCorrect(answer.id)}
            onSave={(value) => actions.onSaveAnswer(answer.id, value)}
            onDelete={() => void actions.onDeleteAnswer(answer.id)}
          />
        ))}
      </ul>

      <form
        className={styles.addAnswer}
        onSubmit={async (event: FormEvent) => {
          event.preventDefault();
          if (newAnswer.trim() && (await actions.onAddAnswer(newAnswer.trim()))) setNewAnswer('');
        }}
      >
        <input
          className={styles.answerText}
          aria-label={t.newAnswer(label)}
          placeholder={t.anotherAnswer}
          maxLength={200}
          value={newAnswer}
          onChange={(event) => setNewAnswer(event.target.value)}
        />
        <button type="submit" className={formStyles.textButton} disabled={!newAnswer.trim() || busy}>
          {t.addAnswer}
        </button>
      </form>
    </fieldset>
  );
}

interface AnswerRowProps {
  answer: AdminQuestion['answers'][number];
  index: number;
  /** Names the question in the labels. */
  label: string;
  /** In-person questions: A, B, C... */
  letter?: string;
  /** The radio group of the question's correct answer. */
  group: string;
  busy: boolean;
  /** Not the correct one, and more than two answers left. */
  deletable: boolean;
  onMarkCorrect: () => void;
  onSave: (text: string) => Promise<boolean>;
  onDelete: () => void;
}

/** One answer: the correct mark, its text (saved by itself) and its delete button. */
function AnswerRow({ answer, index, label, letter, group, busy, deletable, ...actions }: AnswerRowProps) {
  const t = useMessages(adminMessages).quiz;
  const text = useAutosave(answer.text, actions.onSave);
  return (
    <li className={`${styles.answer} ${answer.correct ? styles.correct : ''}`}>
      {letter && (
        <span className={styles.answerLetter} aria-hidden="true">
          {letter}
        </span>
      )}
      <input
        type="radio"
        name={group}
        checked={answer.correct}
        disabled={busy}
        aria-label={t.isCorrect(index + 1)}
        onChange={actions.onMarkCorrect}
      />
      <input
        className={styles.answerText}
        aria-label={t.answer(index + 1, label)}
        maxLength={200}
        value={text.value}
        onChange={(event) => text.onChange(event.target.value)}
        onBlur={text.onBlur}
      />
      <AutosaveNote status={text.status} empty={t.emptyAnswer} />
      <button
        type="button"
        className={formStyles.textButton}
        disabled={busy || !deletable}
        aria-label={t.deleteAnswer(index + 1, label)}
        title={answer.correct ? t.markAnotherFirst : undefined}
        onClick={actions.onDelete}
      >
        ✕
      </button>
    </li>
  );
}

interface NewQuestionFormProps {
  cardName: string;
  busy: boolean;
  onAdd: (question: { text: string; answers: { text: string; correct: boolean }[] }) => Promise<boolean>;
}

function NewQuestionForm({ cardName, busy, onAdd }: NewQuestionFormProps) {
  const uid = useId();
  const [draft, setDraft] = useState(emptyDraft);
  const t = useMessages(adminMessages).quiz;

  const filled = draft.answers.map((answer, index) => ({ text: answer.trim(), correct: index === draft.correct }));
  const answers = filled.filter((answer) => answer.text);
  const valid = draft.text.trim() && answers.length >= 2 && answers.some((answer) => answer.correct);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    if (await onAdd({ text: draft.text.trim(), answers })) setDraft(emptyDraft());
  };

  return (
    <form className={styles.newQuestion} onSubmit={submit} aria-label={t.newQuestionLabel(cardName)}>
      <p className={styles.subTitle}>{t.newQuestion}</p>
      <textarea
        aria-label={t.newQuestionText(cardName)}
        rows={2}
        maxLength={500}
        placeholder={t.newQuestionPlaceholder}
        value={draft.text}
        onChange={(event) => setDraft((current) => ({ ...current, text: event.target.value }))}
      />
      <ul className={styles.answers}>
        {draft.answers.map((answer, index) => (
          <li key={index} className={`${styles.answer} ${draft.correct === index ? styles.correct : ''}`}>
            <input
              type="radio"
              name={`${uid}-correct`}
              checked={draft.correct === index}
              aria-label={t.newIsCorrect(index + 1)}
              onChange={() => setDraft((current) => ({ ...current, correct: index }))}
            />
            <input
              className={styles.answerText}
              aria-label={t.newAnswerLabel(index + 1, cardName)}
              maxLength={200}
              placeholder={t.answerPlaceholder(index + 1)}
              value={answer}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  answers: current.answers.map((item, i) => (i === index ? event.target.value : item)),
                }))
              }
            />
          </li>
        ))}
      </ul>
      <div className={styles.sceneActions}>
        <button
          type="button"
          className={formStyles.textButton}
          disabled={draft.answers.length >= 6}
          onClick={() => setDraft((current) => ({ ...current, answers: [...current.answers, ''] }))}
        >
          {t.plusAnswer}
        </button>
        <button type="submit" className={formStyles.textButton} disabled={!valid || busy}>
          {t.addQuestion}
        </button>
      </div>
      <p className={styles.hint}>{t.newHint}</p>
    </form>
  );
}
