import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import formStyles from '../../../../components/Form/Form.module.css';
import { Modal } from '../../../../components/Modal/Modal';
import { useMessages } from '../../../../i18n';
import { PhotoCheckError, preparePhoto } from '../../../../lib/preparePhoto';
import { toGameError, type GalleryPhoto } from '../../../../services/game';
import { useGameRepository } from '../../game/GameRepositoryContext';
import { usePlayStatus } from '../../game/usePlayStatus';
import { gameMessages } from '../../messages/game';
import { useAuth } from '../../useAuth';
import styles from './WeddingPhotoUpload.module.css';

/** Photos chosen at once, at most (each is shrunk and sent one after the other). */
export const MAX_PHOTOS_AT_ONCE = 10;

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; done: number; total: number }
  | { status: 'finished'; added: number; failed: number; error: string | null };

interface WeddingPhotoUploadProps {
  /** Called with each photo once it is in the gallery (shown at once, before the next refresh). */
  onAdded: (photo: GalleryPhoto) => void;
}

/**
 * The gallery's "add your photos" button and its modal: any guest can add
 * photos of the day, besides the photo challenge ones. They are shown with
 * the guest's name only (no card, no scene).
 *
 * Several photos can be chosen at once; each is checked and shrunk on the
 * phone (preparePhoto: smaller upload, no GPS metadata) and sent one at a
 * time, so a weak connection at the venue is not flooded and a refused photo
 * does not stop the others.
 *
 * Adding photos follows the card game: while it is closed for this user the
 * button is disabled, with a note (the server refuses the upload anyway).
 * Organisers and super admins can still add them, as they can still play.
 */
export function WeddingPhotoUpload({ onAdded }: WeddingPhotoUploadProps) {
  const t = useMessages(gameMessages).gallery.upload;
  const repository = useGameRepository();
  const { auth } = useAuth();
  const inputId = useId();
  const closedNoteId = useId();
  const { canPlay } = usePlayStatus();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  // Closing the modal stops the uploads still to start (the current one ends).
  const session = useRef(0);

  // Object URLs keep the images in memory: release them when replaced.
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const reset = () => {
    setFiles([]);
    setPreviews([]);
    setState({ status: 'idle' });
  };

  const close = () => {
    session.current += 1;
    setOpen(false);
    reset();
  };

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []).slice(0, MAX_PHOTOS_AT_ONCE);
    // The same files can be chosen again after an error.
    event.target.value = '';
    setFiles(chosen);
    setPreviews(chosen.map((file) => URL.createObjectURL(file)));
    setState({ status: 'idle' });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (files.length === 0 || state.status === 'uploading') return;
    const id = ++session.current;
    let added = 0;
    let error: string | null = null;
    setState({ status: 'uploading', done: 0, total: files.length });
    for (const [index, file] of files.entries()) {
      if (id !== session.current) return;
      try {
        onAdded(await repository.addWeddingPhoto(await preparePhoto(file)));
        added += 1;
      } catch (reason) {
        if (reason instanceof PhotoCheckError) {
          error ??= reason.message;
        } else {
          const gameError = toGameError(reason);
          if (gameError.code === 'unauthenticated') {
            auth.logout();
            return;
          }
          error ??= gameError.message;
        }
      }
      if (id === session.current) setState({ status: 'uploading', done: index + 1, total: files.length });
    }
    if (id !== session.current) return;
    setFiles([]);
    setPreviews([]);
    setState({ status: 'finished', added, failed: files.length - added, error });
  };

  const uploading = state.status === 'uploading';

  return (
    <>
      <button
        type="button"
        className={`${formStyles.submit} ${styles.trigger}`}
        onClick={() => setOpen(true)}
        disabled={!canPlay}
        aria-describedby={canPlay ? undefined : closedNoteId}
      >
        {t.trigger}
      </button>
      {!canPlay && (
        <p id={closedNoteId} className={`${styles.muted} ${styles.closed}`}>
          {t.paused}
        </p>
      )}

      {/* Closed while open: the modal stays (the server refuses the upload with its message). */}
      <Modal open={open} onClose={close} title={t.title}>
        <form className={styles.form} onSubmit={submit}>
          <p className={styles.muted}>{t.intro}</p>

          {state.status === 'finished' && (
            <div className={state.failed > 0 ? styles.partial : styles.done} role="status">
              {state.added > 0 && <p className={styles.doneTitle}>{t.added(state.added)}</p>}
              {state.failed > 0 && <p>{t.failed(state.failed, state.error ?? '')}</p>}
            </div>
          )}

          {previews.length > 0 && (
            <ul className={styles.previews} aria-label={t.selected(previews.length)}>
              {previews.map((url, index) => (
                <li key={url}>
                  <img src={url} alt={t.selectedAlt(index + 1)} />
                </li>
              ))}
            </ul>
          )}

          <input
            id={inputId}
            className="visually-hidden"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/*"
            onChange={choose}
            disabled={uploading}
          />
          <label htmlFor={inputId} className={formStyles.secondary}>
            {files.length > 0 ? t.chooseOthers : state.status === 'finished' ? t.chooseMore : t.choose}
          </label>
          <p className={styles.muted}>{t.limit(MAX_PHOTOS_AT_ONCE)}</p>

          <button type="submit" className={formStyles.submit} disabled={files.length === 0 || uploading}>
            {uploading ? t.uploading(Math.min(state.done + 1, state.total), state.total) : t.upload(files.length)}
          </button>
        </form>
      </Modal>
    </>
  );
}
