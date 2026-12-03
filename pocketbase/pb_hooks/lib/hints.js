/// <reference path="../../pb_data/types.d.ts" />

/** The letters hints of the suits (suit_hints), loaded with require(). */

const { t } = require(`${__hooks}/lib/i18n.js`);

/** The suits whose numbered cards hide letters (spades have the "guess who" game instead). */
const LETTER_SUITS = ['hearts', 'diamonds', 'clubs'];
const MAX_LENGTH = 500;

function requireLetterSuit(app, suit) {
  if (!LETTER_SUITS.includes(suit)) throw new NotFoundError(t(app, 'letters_suits_only'));
}

/** The hint of a suit ('' when none). */
function getHint(app, suit) {
  requireLetterSuit(app, suit);
  try {
    return app.findFirstRecordByFilter('suit_hints', 'suit = {:suit}', { suit }).getString('text');
  } catch {
    return '';
  }
}

/** Stores the hint of a suit (empty: no hint), and returns it as stored. */
function setHint(app, suit, value) {
  requireLetterSuit(app, suit);
  const text = String(value ?? '').trim();
  if (text.length > MAX_LENGTH) {
    throw new BadRequestError(t(app, 'check_fields'), {
      text: new ValidationError('validation_hint_length', t(app, 'hint_too_long')),
    });
  }
  let record;
  try {
    record = app.findFirstRecordByFilter('suit_hints', 'suit = {:suit}', { suit });
  } catch {
    record = new Record(app.findCollectionByNameOrId('suit_hints'));
    record.set('suit', suit);
  }
  record.set('text', text);
  app.save(record);
  return text;
}

/** True when the user has collected every numbered card (Ace to 10) of the suit. */
function lettersComplete(app, userId, suit) {
  const numbered = app.findRecordsByFilter('cards', 'suit = {:suit} && rank <= 10', '', 0, 0, { suit });
  if (numbered.length === 0) return false;
  const collected = app.findRecordsByFilter(
    'collected_cards',
    'user = {:user} && card.suit = {:suit} && card.rank <= 10',
    '',
    0,
    0,
    { user: userId, suit },
  );
  return collected.length >= numbered.length;
}

module.exports = { LETTER_SUITS, getHint, setHint, lettersComplete };
