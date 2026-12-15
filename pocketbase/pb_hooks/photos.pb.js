/// <reference path="../pb_data/types.d.ts" />

/**
 * Photo challenge (hearts).
 *
 *   POST /api/game/photos/{cardId}/draw
 *     No photo uploaded yet: draws a random scene from the card's bucket (a
 *     new one on every call, so it cannot be prepared in advance) and stores
 *     it as the user's pending scene. Photo already uploaded: the scene is
 *     locked and returned unchanged, so only the photo can be replaced.
 *
 * The photo itself is uploaded with the standard records API (update of the
 * user's own photo_submissions row, restricted by its updateRule); the hooks
 * below make sure a photo is present and collect the card.
 *
 * Free wedding photos (no card) are created with the records API too
 * (createRule: only for oneself, photo only), only while the game is open,
 * and deleted by their owner (at any time).
 */

routerAdd(
  'POST',
  '/api/game/photos/{cardId}/draw',
  (e) => {
    // Seeing the scene is allowed while the game is closed; uploading is not (below).
    const photos = require(`${__hooks}/lib/photos.js`);
    const card = photos.findPhotoCard(e.app, e.request.pathValue('cardId'));
    const submission = photos.drawScene(e.app, e.auth, card);
    return e.json(200, photos.toDrawResponse(submission));
  },
  $apis.requireAuth('users'),
);

// Uploading (or replacing) a challenge photo must leave a real photo in place
// (the checks are in lib/photos.js). Superusers may remove a photo from the
// admin UI (moderation).
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  // Uploading a challenge photo is playing: not while the game is closed.
  require(`${__hooks}/lib/settings.js`).requirePlaying(e);
  require(`${__hooks}/lib/photos.js`).requireRealPhoto(e.app, e.record);
  e.next();
}, 'photo_submissions');

// A free wedding photo (no card: the createRule refuses anything else). Adding
// photos follows the game: refused (423) while it is closed for this user, like
// a move of the game (organisers can still add them). The name shown in the
// gallery is the uploader's, set here.
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next();
  require(`${__hooks}/lib/settings.js`).requirePlaying(e);
  const photos = require(`${__hooks}/lib/photos.js`);
  const { t } = require(`${__hooks}/lib/i18n.js`);
  photos.requireRealPhoto(e.app, e.record);
  if (e.auth && photos.countFreePhotos(e.app, e.auth.id) >= photos.MAX_FREE_PHOTOS) {
    throw new BadRequestError(t(e.app, 'free_photos_limit', { max: photos.MAX_FREE_PHOTOS }));
  }
  if (e.auth) e.record.set('player', photos.playerName(e.auth));
  e.next();
}, 'photo_submissions');

// A stored challenge photo collects the card.
onRecordAfterUpdateSuccess((e) => {
  if (e.record.getString('photo') && e.record.getString('card')) {
    const { collect } = require(`${__hooks}/lib/collection.js`);
    collect(e.app, e.record.getString('user'), e.record.getString('card'));
  }
  e.next();
}, 'photo_submissions');
