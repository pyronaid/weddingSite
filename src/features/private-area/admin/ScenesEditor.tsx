import { useId, useRef, useState, type FormEvent } from 'react';
import formStyles from '../../../components/Form/Form.module.css';
import { useMessages } from '../../../i18n';
import { toAdminError, type AdminScene } from '../../../services/admin';
import { adminMessages } from '../messages/admin';
import { useAdminRepository } from './AdminRepositoryContext';
import { AutosaveNote } from './AutosaveNote';
import { useAutosave } from './useAutosave';
import styles from './admin.module.css';

interface ScenesEditorProps {
  cardId: string;
  cardName: string;
  scenes: AdminScene[];
  /** After every change saved on the server, with the whole new list. */
  onChange?: (scenes: AdminScene[]) => void;
}

/**
 * The bucket of photo scenes of a numbered hearts card. Edits of the texts
 * save themselves (useAutosave); adding a scene has its button, so nothing
 * half-typed is created; deleting asks for a confirmation.
 */
export function ScenesEditor({ cardId, cardName, scenes: initial, onChange }: ScenesEditorProps) {
  const repository = useAdminRepository();
  const messages = useMessages(adminMessages);
  const t = messages.scenes;
  const newId = useId();
  const [scenes, setScenes] = useState(initial);
  // The latest list, for the handlers: each change starts from the previous one.
  const latest = useRef(initial);
  const commit = (change: (list: AdminScene[]) => AdminScene[]) => {
    latest.current = change(latest.current);
    setScenes(latest.current);
    onChange?.(latest.current);
  };
  const [newText, setNewText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (reason) {
      const failure = toAdminError(reason);
      setError(failure.fieldErrors.text ?? failure.message);
    } finally {
      setBusy(null);
    }
  };

  /** An autosaved text: no "busy" (the buttons stay usable while typing); errors shown as usual. */
  const save = async (sceneId: string, text: string) => {
    // Deleted meanwhile (a change still waiting is saved when its field goes away).
    if (!latest.current.some((item) => item.id === sceneId)) return true;
    setError(null);
    try {
      const updated = await repository.updateScene(sceneId, text);
      commit((list) => list.map((item) => (item.id === sceneId ? updated : item)));
      return true;
    } catch (reason) {
      const failure = toAdminError(reason);
      setError(failure.fieldErrors.text ?? failure.message);
      return false;
    }
  };

  const remove = (scene: AdminScene) =>
    run(scene.id, async () => {
      await repository.deleteScene(scene.id);
      commit((list) => list.filter((item) => item.id !== scene.id));
      setConfirming(null);
    });

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!newText.trim()) return;
    void run('new', async () => {
      const created = await repository.addScene(cardId, newText.trim());
      commit((list) => [...list, created]);
      setNewText('');
    });
  };

  return (
    <div className={styles.scenes}>
      <p className={styles.subTitle}>
        {t.title} <span className={styles.count}>({scenes.length})</span>
      </p>
      {scenes.length === 0 && <p className={styles.warning}>{t.none}</p>}
      {scenes.length > 0 && <p className={styles.hint}>{t.autosaved}</p>}
      <ul className={styles.sceneList}>
        {scenes.map((scene, index) => (
          <SceneRow
            key={scene.id}
            scene={scene}
            label={t.scene(index + 1, cardName)}
            deleteLabel={t.deleteLabel(index + 1, cardName)}
            busy={busy !== null}
            confirming={confirming === scene.id}
            onSave={(text) => save(scene.id, text)}
            onAskDelete={() => setConfirming(scene.id)}
            onDelete={() => void remove(scene)}
          />
        ))}
      </ul>

      <form className={styles.sceneRow} onSubmit={add}>
        <label htmlFor={newId} className="visually-hidden">
          {t.newLabel(cardName)}
        </label>
        <textarea
          id={newId}
          rows={2}
          maxLength={300}
          placeholder={t.placeholder}
          value={newText}
          onChange={(event) => setNewText(event.target.value)}
        />
        <div className={styles.sceneActions}>
          <button type="submit" className={formStyles.textButton} disabled={!newText.trim() || busy !== null}>
            {busy === 'new' ? t.adding : t.add}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

interface SceneRowProps {
  scene: AdminScene;
  label: string;
  deleteLabel: string;
  busy: boolean;
  confirming: boolean;
  onSave: (text: string) => Promise<boolean>;
  onAskDelete: () => void;
  onDelete: () => void;
}

/** One scene: its text (saved by itself) and its two-step delete. */
function SceneRow({ scene, label, deleteLabel, busy, confirming, onSave, onAskDelete, onDelete }: SceneRowProps) {
  const messages = useMessages(adminMessages);
  const text = useAutosave(scene.text, onSave);
  return (
    <li className={styles.sceneRow}>
      <textarea
        aria-label={label}
        rows={2}
        maxLength={300}
        value={text.value}
        onChange={(event) => text.onChange(event.target.value)}
        onBlur={text.onBlur}
      />
      <div className={styles.sceneActions}>
        <AutosaveNote status={text.status} empty={messages.scenes.emptyScene} />
        {confirming ? (
          <button
            type="button"
            className={`${formStyles.textButton} ${styles.danger}`}
            disabled={busy}
            onClick={onDelete}
          >
            {messages.common.confirmDelete}
          </button>
        ) : (
          <button
            type="button"
            className={formStyles.textButton}
            disabled={busy}
            onClick={onAskDelete}
            aria-label={deleteLabel}
          >
            {messages.common.delete}
          </button>
        )}
      </div>
    </li>
  );
}
