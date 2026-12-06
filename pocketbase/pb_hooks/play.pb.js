/// <reference path="../pb_data/types.d.ts" />

/**
 * Whether the logged-in user can play now (the super admins can close the
 * game for the guests: Site settings → Sign-up code). While it is closed,
 * guests still see the suits, the rules and their cards; the playing
 * endpoints answer 423 (pb_hooks/lib/settings.js, requirePlaying).
 *
 *   GET /api/game/status    {enabled, canPlay}
 */
routerAdd(
  'GET',
  '/api/game/status',
  (e) => {
    const settings = require(`${__hooks}/lib/settings.js`);
    return e.json(200, { enabled: settings.gameEnabled(e.app), canPlay: settings.canPlay(e.app, e.auth) });
  },
  $apis.requireAuth('users'),
);
