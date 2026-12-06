import type { GameRepository, PlayStatus } from '../../../services/game';
import { useGameQuery } from './useGameQuery';

const loadPlayStatus = (repository: GameRepository) => repository.getPlayStatus();

/** Open: what the page assumes until it knows (the server refuses play anyway while closed). */
const OPEN: PlayStatus = { enabled: true, canPlay: true };

/** Whether the game is open, and whether this user can play now. */
export function usePlayStatus(): PlayStatus {
  const query = useGameQuery(loadPlayStatus);
  return query.status === 'success' ? query.data : OPEN;
}
