import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import formStyles from '../../../components/Form/Form.module.css';
import { CardHeader } from '../../../components/InfoCard/CardHeader';
import { Modal } from '../../../components/Modal/Modal';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { useMessages } from '../../../i18n';
import {
  cardName,
  rankName,
  signFileUrl,
  toGameError,
  type GalleryChallenge,
  type GalleryPhoto,
} from '../../../services/game';
import { WeddingPhotoUpload } from '../components/WeddingPhotoUpload/WeddingPhotoUpload';
import { useGameRepository } from '../game/GameRepositoryContext';
import { SUIT_META, suitPath } from '../game/suits';
import { useFileToken } from '../game/useFileToken';
import { useGalleryFeed } from '../game/useGalleryFeed';
import { gameMessages } from '../messages/game';
import { useAuth } from '../useAuth';
import styles from './GalleryPage.module.css';

const cardLabel = ({ rank, suit }: GalleryChallenge) => cardName(rank, suit);
const shortCard = ({ rank, suit }: GalleryChallenge) =>
  `${rank === 1 ? 'A' : rank > 10 ? rankName(rank)[0] : rank}${SUIT_META[suit].symbol}`;

/**
 * Photos of every guest, newest first, refreshed automatically: the photo
 * challenge ones (labelled with the card and the scene) and the free wedding
 * photos any guest can add here (labelled with the guest's name only).
 */
export function GalleryPage() {
  const t = useMessages(gameMessages);
  useDocumentTitle(t.gallery.documentTitle);
  const label = (photo: GalleryPhoto) => (photo.challenge ? photo.challenge.scene : t.gallery.freeTile(photo.player));
  const feed = useGalleryFeed();
  // Photos are protected files: every URL needs a (renewed) token.
  const { token, renew } = useFileToken();
  const [selected, setSelected] = useState<GalleryPhoto | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const { loadMore, hasMore } = feed;

  // Infinite scroll: load the next page shortly before reaching the end.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadMore(), {
      rootMargin: '600px 0px',
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  return (
    <div className={styles.page} data-layout="wide">
      <CardHeader id="gallery-title" eyebrow={t.gallery.eyebrow} title={t.gallery.title} />
      <p className={styles.intro}>{t.gallery.intro}</p>
      <WeddingPhotoUpload onAdded={feed.add} />

      <p className="visually-hidden" aria-live="polite">
        {feed.newCount > 0 && t.gallery.newPhotos(feed.newCount)}
      </p>

      {feed.status === 'loading' && (
        <p className={styles.status} role="status">
          {t.gallery.loading}
        </p>
      )}

      {feed.status === 'error' && feed.error && (
        <div role="alert" className={`${formStyles.notice} ${formStyles.noticeError}`}>
          {feed.error.message}{' '}
          <button type="button" className={formStyles.textButton} onClick={feed.retry}>
            {t.tryAgain}
          </button>
        </div>
      )}

      {feed.status === 'ready' && feed.photos.length === 0 && (
        <p className={`${formStyles.notice} ${styles.status}`}>{t.gallery.empty}</p>
      )}

      {feed.photos.length > 0 && (
        <ul className={styles.grid} aria-label={t.gallery.list}>
          {feed.photos.map((photo) => (
            <li key={photo.id} className={styles.item}>
              <button
                type="button"
                className={styles.tile}
                onClick={() => setSelected(photo)}
                aria-label={
                  photo.challenge
                    ? t.gallery.tile(photo.challenge.scene, photo.player, cardLabel(photo.challenge))
                    : t.gallery.freeTile(photo.player)
                }
              >
                {token && (
                  <img
                    src={signFileUrl(photo.thumbUrl, token)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={480}
                    height={480}
                    onError={renew}
                  />
                )}
                <span className={styles.caption} aria-hidden="true">
                  {photo.challenge && <span className={styles.badge}>{shortCard(photo.challenge)}</span>} {photo.player}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {feed.hasMore && (
        <div ref={sentinel} className={styles.more}>
          <button type="button" className={formStyles.secondary} onClick={feed.loadMore} disabled={feed.loadingMore}>
            {feed.loadingMore ? t.gallery.loadingMore : t.gallery.loadMore}
          </button>
        </div>
      )}

      <Link to={suitPath('hearts')} className={formStyles.secondary}>
        {t.gallery.back}
      </Link>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? label(selected) : ''}
        size="wide"
      >
        {selected && (
          <figure className={styles.large}>
            {token && <img src={signFileUrl(selected.largeUrl, token)} alt={label(selected)} onError={renew} />}
            <figcaption>
              {selected.challenge ? (
                <>
                  {t.gallery.caughtBy} <strong>{selected.player}</strong> · {cardLabel(selected.challenge)}
                </>
              ) : (
                <>
                  {t.gallery.takenBy} <strong>{selected.player}</strong>
                </>
              )}
            </figcaption>
            {selected.own && !selected.challenge && (
              <RemovePhoto
                key={selected.id}
                photo={selected}
                onRemoved={() => {
                  feed.remove(selected.id);
                  setSelected(null);
                }}
              />
            )}
          </figure>
        )}
      </Modal>
    </div>
  );
}

/** Deletes one of the user's own free photos, after a confirmation. */
function RemovePhoto({ photo, onRemoved }: { photo: GalleryPhoto; onRemoved: () => void }) {
  const t = useMessages(gameMessages).gallery;
  const repository = useGameRepository();
  const { auth } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setRemoving(true);
    setError(null);
    try {
      await repository.deleteWeddingPhoto(photo.id);
      onRemoved();
    } catch (reason) {
      const gameError = toGameError(reason);
      // Already gone (deleted from another device): just hide it.
      if (gameError.code === 'not_found') return onRemoved();
      if (gameError.code === 'unauthenticated') auth.logout();
      setError(gameError.message);
      setRemoving(false);
    }
  };

  if (!confirming) {
    return (
      <button type="button" className={`${formStyles.textButton} ${styles.remove}`} onClick={() => setConfirming(true)}>
        {t.remove}
      </button>
    );
  }
  return (
    <div className={styles.confirm} role="group" aria-label={t.remove}>
      <p>{t.removeQuestion}</p>
      <div className={styles.confirmActions}>
        <button type="button" className={formStyles.secondary} onClick={() => setConfirming(false)} disabled={removing}>
          {t.removeCancel}
        </button>
        <button type="button" className={`${formStyles.submit} ${styles.danger}`} onClick={remove} disabled={removing}>
          {removing ? t.removing : t.removeConfirm}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
