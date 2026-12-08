import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import formStyles from '../../../components/Form/Form.module.css';
import { toAdminError, type AdminPerson, type AdminRepository, type PersonFields } from '../../../services/admin';
import { useMessages } from '../../../i18n';
import { GUESS_RANKS, rankName } from '../../../services/game';
import { adminMessages } from '../messages/admin';
import { useAdminRepository } from './AdminRepositoryContext';
import { AutosaveNote } from './AutosaveNote';
import { useAdminQuery } from './useAdminQuery';
import { useAutosave, type AutosaveStatus } from './useAutosave';
import { moveItem, useReorder } from './useReorder';
import styles from './admin.module.css';

/** One hint per spades card (Ace to 7, Jack, Queen, King): hint n belongs to GUESS_RANKS[n]. */
const RANKS = GUESS_RANKS.length;
const RANK_IDS = Array.from({ length: RANKS }, (_, id) => id);
const hintCard = (index: number) => rankName(GUESS_RANKS[index]);
const loadPeople = (repository: AdminRepository) => repository.getPeople();

const fullName = (person: PersonFields) => `${person.firstName} ${person.lastName}`.trim();

/**
 * The people of the "guess who" game (spades): each player is given one of
 * them at random, and each spades card reveals one of its 10 hints.
 */
export function PeopleEditor({ onChange }: { onChange?: (people: AdminPerson[]) => void } = {}) {
  const query = useAdminQuery(loadPeople);
  const repository = useAdminRepository();
  // Local changes on top of the loaded list.
  const [people, setPeople] = useState<AdminPerson[] | null>(null);
  const list = people ?? (query.status === 'success' ? query.data : []);
  // The latest list, for the saves: they answer later, maybe after other changes.
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  });
  const [adding, setAdding] = useState(0);
  const messages = useMessages(adminMessages);
  const t = messages.people;

  // Every saved change, also told to the page (e.g. the organisers' overview counts the people).
  const update = (change: (list: AdminPerson[]) => AdminPerson[]) => {
    latest.current = change(latest.current);
    setPeople(latest.current);
    onChange?.(latest.current);
  };
  const replace = (updated: AdminPerson) =>
    update((all) => all.map((item) => (item.id === updated.id ? updated : item)));

  return (
    <section className={styles.people} aria-labelledby="people-title">
      <h3 id="people-title" className={styles.panelTitle}>
        {t.title}
      </h3>
      <p className={styles.hint}>
        {t.intro}
      </p>
      <p className={styles.hint}>{t.autosaved}</p>

      {query.status === 'loading' && (
        <p className={styles.help} role="status">
          {t.loading}
        </p>
      )}
      {query.status === 'error' && (
        <div role="alert" className={`${formStyles.notice} ${formStyles.noticeError}`}>
          {query.error.message}{' '}
          <button type="button" className={formStyles.textButton} onClick={query.retry}>
            {messages.common.tryAgain}
          </button>
        </div>
      )}

      {query.status === 'success' && (
        <>
          {list.length === 0 && <p className={styles.warning}>{t.none}</p>}
          {list.map((person) => (
            <details key={person.id} className={styles.person}>
              <summary>
                <strong>{fullName(person)}</strong>
                <span className={styles.count}>{t.stats(person.assigned, person.found)}</span>
              </summary>
              <PersonEditor
                person={person}
                onSave={async (fields) => replace(await repository.updatePerson(person.id, fields))}
                onDelete={
                  person.assigned === 0
                    ? async () => {
                        await repository.deletePerson(person.id);
                        update((all) => all.filter((item) => item.id !== person.id));
                      }
                    : undefined
                }
              />
            </details>
          ))}

          <details className={`${styles.person} ${styles.newPerson}`}>
            <summary>
              <strong>{t.add}</strong>
            </summary>
            {/* Keyed: after an add the form starts empty again. */}
            <NewPersonForm
              key={adding}
              onSubmit={async (fields) => {
                const created = await repository.addPerson(fields);
                update((all) => [...all, created]);
                setAdding((n) => n + 1);
              }}
            />
          </details>
        </>
      )}
    </section>
  );
}

/** One field of the person form: its control, and what is said under it (an autosave note). */
interface FieldSlot {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  note?: ReactNode;
}

interface PersonLayoutProps {
  name: FieldSlot;
  surname: FieldSlot;
  /** The hints' row ids in card order: the id keeps its row (and focus) while it is moved. */
  hintIds: number[];
  /** The control of one hint (see HintInput). */
  renderHint: (rowId: number, controlId: string, placeholder: string | undefined) => ReactNode;
  /** A hint moved to another card. */
  onMove: (from: number, to: number) => void;
  children?: ReactNode;
}

/**
 * The fields of a person, shared by the new-person form and the editor of an
 * existing one: name, surname and the 10 hints, which can be dragged (or
 * moved with the arrow keys) to another card. The texts move, the cards stay:
 * the Ace's hint is always the first one.
 */
function PersonLayout({ name, surname, hintIds, renderHint, onMove, children }: PersonLayoutProps) {
  const uid = useId();
  const [announcement, setAnnouncement] = useState('');
  const t = useMessages(adminMessages).people;
  const { listRef, dragging, handleProps } = useReorder<HTMLOListElement>(hintIds.length, (from, to) => {
    onMove(from, to);
    setAnnouncement(t.moved(hintCard(to)));
  });

  const nameField = (id: string, label: string, slot: FieldSlot) => (
    <div className={formStyles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={slot.value}
        maxLength={60}
        autoComplete="off"
        onChange={(event) => slot.onChange(event.target.value)}
        onBlur={slot.onBlur}
      />
      {slot.note}
    </div>
  );

  return (
    <div className={styles.fields}>
      <div className={styles.nameRow}>
        {nameField(`${uid}-first`, t.name, name)}
        {nameField(`${uid}-last`, t.surname, surname)}
      </div>
      <p className={styles.hint}>{t.nameHint}</p>

      <p id={`${uid}-reorder`} className={styles.hint}>
        {t.reorderBefore} <span aria-hidden="true">⠿</span> {t.reorderAfter}
      </p>
      <ol ref={listRef} className={styles.hintList}>
        {hintIds.map((id, index) => (
          <li key={id} className={`${styles.hintRow} ${dragging === index ? styles.dragging : ''}`}>
            <label htmlFor={`${uid}-hint-${id}`} className={styles.hintRank}>
              {hintCard(index)}
            </label>
            <button
              type="button"
              className={styles.dragHandle}
              aria-label={t.move(hintCard(index))}
              aria-describedby={`${uid}-reorder`}
              {...handleProps(index)}
            >
              <span aria-hidden="true">⠿</span>
            </button>
            {renderHint(id, `${uid}-hint-${id}`, index === 0 ? t.hintPlaceholder : undefined)}
          </li>
        ))}
      </ol>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
      {children}
    </div>
  );
}

/** The text of a hint, and what is said next to it (an autosave note). */
function HintInput({ id, placeholder, slot }: { id: string; placeholder?: string; slot: FieldSlot }) {
  return (
    <>
      <textarea
        id={id}
        rows={1}
        maxLength={300}
        value={slot.value}
        placeholder={placeholder}
        onChange={(event) => slot.onChange(event.target.value)}
        onBlur={slot.onBlur}
      />
      {slot.note}
    </>
  );
}

/** A hint of an existing person, saved by itself. */
function AutosaveHint({
  id,
  placeholder,
  saved,
  onSave,
}: {
  id: string;
  placeholder?: string;
  saved: string;
  onSave: (text: string) => Promise<boolean>;
}) {
  const empty = useMessages(adminMessages).common.emptyNotSaved;
  const text = useAutosave(saved, onSave);
  return (
    <HintInput
      id={id}
      placeholder={placeholder}
      slot={{ ...text, note: <AutosaveNote status={text.status} empty={empty} /> }}
    />
  );
}

/** A new person: written in full, then added with its button (nothing half-written is created). */
function NewPersonForm({ onSubmit }: { onSubmit: (fields: PersonFields) => Promise<void> }) {
  const [names, setNames] = useState({ firstName: '', lastName: '' });
  const [hints, setHints] = useState(() => RANK_IDS.map((id) => ({ id, text: '' })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messages = useMessages(adminMessages);
  const t = messages.people;

  const current: PersonFields = {
    firstName: names.firstName.trim(),
    lastName: names.lastName.trim(),
    hints: hints.map((hint) => hint.text.trim()),
  };
  const started = Boolean(current.firstName || current.lastName || current.hints.some(Boolean));
  const filled = Boolean(current.firstName && current.lastName) && current.hints.every(Boolean);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!filled || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(current);
    } catch (reason) {
      setError(toAdminError(reason).message);
      setBusy(false);
    }
  };

  const name = (key: 'firstName' | 'lastName'): FieldSlot => ({
    value: names[key],
    onChange: (value) => setNames((previous) => ({ ...previous, [key]: value })),
  });

  return (
    <form onSubmit={submit} noValidate>
      <PersonLayout
        name={name('firstName')}
        surname={name('lastName')}
        hintIds={hints.map((hint) => hint.id)}
        renderHint={(rowId, controlId, placeholder) => (
          <HintInput
            id={controlId}
            placeholder={placeholder}
            slot={{
              value: hints.find((hint) => hint.id === rowId)?.text ?? '',
              onChange: (text) =>
                setHints((list) => list.map((item) => (item.id === rowId ? { ...item, text } : item))),
            }}
          />
        )}
        onMove={(from, to) => setHints((list) => moveItem(list, from, to))}
      >
        <div className={styles.saveRow}>
          <button type="submit" className={formStyles.textButton} disabled={!filled || busy}>
            {busy ? messages.common.saving : t.addPerson}
          </button>
        </div>
        {!filled && started && <p className={styles.hint}>{t.incomplete}</p>}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </PersonLayout>
    </form>
  );
}

/** What a person editor keeps: the names, and the hint texts by row id (the order is apart). */
interface PersonTexts {
  firstName: string;
  lastName: string;
  hints: Record<number, string>;
}

const textsOf = (person: PersonFields, ids: number[]): PersonTexts => ({
  firstName: person.firstName,
  lastName: person.lastName,
  hints: Object.fromEntries(ids.map((id, index) => [id, person.hints[index] ?? ''])),
});

interface PersonEditorProps {
  person: AdminPerson;
  onSave: (fields: PersonFields) => Promise<void>;
  /** Absent when the person cannot be deleted (already given to a guest). */
  onDelete?: () => Promise<void>;
}

/**
 * An existing person, saved as it is edited: each text once the typing stops
 * or the field is left (useAutosave), a moved hint at once.
 *
 * The server stores a person as a whole (name, surname and all 10 hints), so
 * every save sends all of it, as written here: the saves go out one at a time,
 * in order, so a slow answer never brings back an older version. A field left
 * empty is not saved (every person needs all of them).
 */
function PersonEditor({ person, onSave, onDelete }: PersonEditorProps) {
  const messages = useMessages(adminMessages);
  const [ids, setIds] = useState(RANK_IDS);
  const order = useRef(RANK_IDS);
  // As written here (sent with every save) and as last stored (what each field compares with).
  const [stored, setStored] = useState(() => textsOf(person, RANK_IDS));
  const written = useRef(stored);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const deleted = useRef(false);
  const [moveStatus, setMoveStatus] = useState<AutosaveStatus>('idle');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Sends the whole person as written now, after the saves already on their way. */
  const persist = (): Promise<boolean> => {
    const run = queue.current.then(async () => {
      if (deleted.current) return true;
      const sentOrder = order.current;
      const sent = written.current;
      setError(null);
      try {
        await onSave({
          firstName: sent.firstName,
          lastName: sent.lastName,
          hints: sentOrder.map((id) => sent.hints[id]),
        });
        setStored(sent);
        return true;
      } catch (reason) {
        setError(toAdminError(reason).message);
        return false;
      }
    });
    queue.current = run;
    return run;
  };

  const saveName = (key: 'firstName' | 'lastName') => (text: string) => {
    written.current = { ...written.current, [key]: text };
    return persist();
  };
  const saveHint = (id: number) => (text: string) => {
    written.current = { ...written.current, hints: { ...written.current.hints, [id]: text } };
    return persist();
  };
  const move = async (from: number, to: number) => {
    order.current = moveItem(order.current, from, to);
    setIds(order.current);
    setMoveStatus('saving');
    setMoveStatus((await persist()) ? 'saved' : 'error');
  };

  const remove = async () => {
    if (!onDelete) return;
    setBusy(true);
    setError(null);
    // No save after this point: a change still waiting is dropped with the person.
    deleted.current = true;
    try {
      await onDelete();
    } catch (reason) {
      deleted.current = false;
      setError(toAdminError(reason).message);
      setBusy(false);
    }
  };

  const firstName = useAutosave(stored.firstName, saveName('firstName'));
  const lastName = useAutosave(stored.lastName, saveName('lastName'));
  const nameSlot = (field: ReturnType<typeof useAutosave>): FieldSlot => ({
    ...field,
    note: <AutosaveNote status={field.status} empty={messages.common.emptyNotSaved} />,
  });

  return (
    <PersonLayout
      name={nameSlot(firstName)}
      surname={nameSlot(lastName)}
      hintIds={ids}
      renderHint={(rowId, controlId, placeholder) => (
        <AutosaveHint id={controlId} placeholder={placeholder} saved={stored.hints[rowId]} onSave={saveHint(rowId)} />
      )}
      onMove={(from, to) => void move(from, to)}
    >
      <div className={styles.saveRow}>
        {onDelete &&
          (confirming ? (
            <button
              type="button"
              className={`${formStyles.textButton} ${styles.danger}`}
              disabled={busy}
              onClick={() => void remove()}
            >
              {messages.common.confirmDelete}
            </button>
          ) : (
            <button type="button" className={formStyles.textButton} disabled={busy} onClick={() => setConfirming(true)}>
              {messages.common.delete}
            </button>
          ))}
        <AutosaveNote status={moveStatus} empty="" />
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </PersonLayout>
  );
}
