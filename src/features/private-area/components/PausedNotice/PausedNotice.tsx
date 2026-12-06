import formStyles from '../../../../components/Form/Form.module.css';
import { useMessages } from '../../../../i18n';
import type { PlayStatus } from '../../../../services/game';
import { gameMessages } from '../../messages/game';

/**
 * Says the game is closed: to guests, that they cannot play for now; to
 * organisers and super admins, that they still can (to test). Nothing when open.
 */
export function PausedNotice({ status, className = '' }: { status: PlayStatus; className?: string }) {
  const t = useMessages(gameMessages).paused;
  if (status.enabled) return null;
  return (
    <p role="status" className={`${formStyles.notice} ${className}`}>
      {status.canPlay ? t.organisers : t.guests}
    </p>
  );
}
