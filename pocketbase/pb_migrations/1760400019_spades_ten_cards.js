/// <reference path="../pb_data/types.d.ts" />

/**
 * The "guess who" (spades) has 10 cards instead of 13: 13 hints to find one
 * person were too many. The 8, 9 and 10 of spades are removed, so the game
 * goes from the 7 straight to the Jack (the other suits keep all 13 cards).
 *
 * Removed with them: the collected rows and the selfies sent for them
 * (cascade), and the hints of those ranks (hints are kept by rank number,
 * not linked to the cards, so they are deleted here).
 *
 * One thing needs care first: a later selfie confirmed as "same person as
 * before" points (`same_as`) at the selfie that holds the photo. When that one belongs to a removed card, it takes the place of the
 * first card that pointed at it, so no photo is lost.
 */
const SUIT = 'spades';
const REMOVED = [8, 9, 10];

migrate(
  (app) => {
    const removed = app.findRecordsByFilter('cards', 'suit = {:suit} && rank >= 8 && rank <= 10', '', 0, 0, {
      suit: SUIT,
    });
    const removedIds = new Set(removed.map((card) => card.id));
    const rankOf = Object.fromEntries(
      app
        .findRecordsByFilter('cards', 'suit = {:suit}', '', 0, 0, { suit: SUIT })
        .map((card) => [card.id, card.getInt('rank')]),
    );

    for (const card of removed) {
      const selfies = app.findRecordsByFilter('guess_selfies', 'card = {:card}', '', 0, 0, { card: card.id });
      for (const holder of selfies) {
        if (holder.getString('same_as')) continue; // no photo of its own: nothing to keep
        const dependants = app
          .findRecordsByFilter('guess_selfies', 'same_as = {:id}', '', 0, 0, { id: holder.id })
          .filter((selfie) => !removedIds.has(selfie.getString('card')))
          .sort((a, b) => rankOf[a.getString('card')] - rankOf[b.getString('card')]);
        if (dependants.length === 0) continue;
        // The holder moves to the first card that confirmed it; that card's own row goes.
        const first = dependants[0];
        const target = first.getString('card');
        app.delete(first);
        holder.set('card', target);
        app.save(holder);
      }
    }

    for (const card of removed) app.delete(card);
    for (const hint of app.findRecordsByFilter('guess_hints', 'rank >= 8 && rank <= 10', '', 0, 0)) {
      app.delete(hint);
    }
  },
  (app) => {
    // The cards come back empty: their hints have to be written again by the organisers.
    const cards = app.findCollectionByNameOrId('cards');
    for (const rank of REMOVED) {
      const record = new Record(cards);
      record.set('suit', SUIT);
      record.set('rank', rank);
      app.save(record);
    }
  },
);
