/// <reference path="../pb_data/types.d.ts" />

/**
 * The letters hint of a suit, for the guests (logged-in users only). It
 * leaves the server only for a guest who collected all the numbered cards
 * (Ace to 10) of the suit; before that, the answer is {hint: null}, the same
 * as for a suit without a hint.
 *
 *   GET /api/game/suits/{suit}/hint    {hint: string | null}
 */
routerAdd(
  'GET',
  '/api/game/suits/{suit}/hint',
  (e) => {
    const hints = require(`${__hooks}/lib/hints.js`);
    const suit = e.request.pathValue('suit');
    const text = hints.getHint(e.app, suit);
    const hint = text && hints.lettersComplete(e.app, e.auth.id, suit) ? text : null;
    return e.json(200, { hint });
  },
  $apis.requireAuth('users'),
);
