import { useState } from 'react';
import { previousGuessRank, type GameRepository, type GuessStatus, type Suit } from '../../../../services/game';
import { useGameQuery } from '../../game/useGameQuery';
import { usePlayStatus } from '../../game/usePlayStatus';
import { GuessChallenge } from '../GuessChallenge/GuessChallenge';
import { GuessPanel } from '../GuessPanel/GuessPanel';
import { SuitCollection } from '../SuitCollection/SuitCollection';

const loadStatus = (repository: GameRepository) => repository.getGuessStatus();

/**
 * Spades: "guess who". The cards unlock in order (each one needs the
 * previous card's selfie); after the King comes the final guess.
 */
export function SpadesCollection({ suit }: { suit: Suit }) {
  const query = useGameQuery(loadStatus);
  // A correct guess returns the new status: no need to reload it.
  const [found, setFound] = useState<GuessStatus | null>(null);
  const status = found ?? (query.status === 'success' ? query.data : undefined);
  const { refresh } = query;
  // The final guess is playing too: not while the game is closed for this user.
  const play = usePlayStatus();

  return (
    <SuitCollection
      suit={suit}
      afterRules={play.canPlay ? <GuessPanel status={status} onFound={setFound} /> : null}
      renderCardAction={(card, refreshCards, cards, canPlay) => {
        // Closed game: no card can be opened.
        if (!canPlay) return null;
        // The order skips the 8, 9 and 10: the Jack waits for the 7.
        const previousRank = previousGuessRank(card.rank);
        const previous = cards.find((other) => other.rank === previousRank);
        return (
          <GuessChallenge
            card={card}
            locked={previousRank !== undefined && !previous?.collected}
            onCollected={() => {
              refreshCards();
              // The first selfie means the person is drawn; the last one opens the guess.
              refresh();
            }}
          />
        );
      }}
    />
  );
}
