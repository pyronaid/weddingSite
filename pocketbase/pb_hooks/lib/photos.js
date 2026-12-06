/// <reference path="../../pb_data/types.d.ts" />

/** Helpers for pb_hooks/photos.pb.js (loaded with require()). */

const { t } = require(`${__hooks}/lib/i18n.js`);

const PHOTO_SUIT = 'hearts';
const FACE_NAMES = { 11: 'Jack', 12: 'Queen', 13: 'King' };

/** The hearts card for a draw, or a 404. */
function findPhotoCard(app, cardId) {
  let card;
  try {
    card = app.findRecordById('cards', cardId || '');
  } catch {
    throw new NotFoundError(t(app, 'card_not_found'));
  }
  if (card.getString('suit') !== PHOTO_SUIT) throw new NotFoundError(t(app, 'no_photo_challenge'));
  return card;
}

function findSubmission(app, userId, cardId) {
  try {
    return app.findFirstRecordByFilter('photo_submissions', 'user = {:user} && card = {:card}', {
      user: userId,
      card: cardId,
    });
  } catch {
    return null;
  }
}

/** The name a photo is shown with: the first name only, since every guest sees it. */
function playerName(auth) {
  return (auth.getString('name').trim().split(/\s+/)[0] || 'A guest').slice(0, 60);
}

/** Random scene of the card's bucket, avoiding `excludeId` when there is a choice. */
function pickScene(app, cardId, excludeId) {
  const scenes = app.findRecordsByFilter('photo_scenes', 'card = {:card}', '', 0, 0, { card: cardId });
  if (scenes.length === 0) throw new NotFoundError(t(app, 'no_scenes'));
  const pool = scenes.length > 1 ? scenes.filter((scene) => scene.id !== excludeId) : scenes;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Draws (or, once a photo exists, keeps) the user's scene for a card. */
function drawScene(app, auth, card) {
  let submission = findSubmission(app, auth.id, card.id);
  if (submission && submission.getString('photo')) return submission; // locked

  if (!submission) {
    submission = new Record(app.findCollectionByNameOrId('photo_submissions'));
    submission.set('user', auth.id);
    submission.set('card', card.id);
  }
  submission.set('player', playerName(auth));

  const face = FACE_NAMES[card.getInt('rank')];
  if (face) {
    submission.set('scene', '');
    submission.set('scene_text', `The ${face} of hearts will tell you the scene in person: go and find them!`);
  } else {
    const scene = pickScene(app, card.id, submission.getString('scene'));
    submission.set('scene', scene.id);
    submission.set('scene_text', scene.getString('text'));
  }
  app.save(submission);
  return submission;
}

function toDrawResponse(submission) {
  const photo = submission.getString('photo');
  return {
    submissionId: submission.id,
    collectionId: submission.collection().id,
    scene: submission.getString('scene_text'),
    locked: Boolean(photo),
    photo,
  };
}

/**
 * The request leaves a real photo on the record, or a 400. The file field
 * already checks the type from the file CONTENT (JPEG, PNG or WebP; a renamed
 * text/SVG/GIF file is rejected) and the 10 MB limit.
 */
function requireRealPhoto(app, record) {
  // A just-uploaded file is still pending here.
  const uploaded = record.getUnsavedFiles('photo');
  if (!record.getString('photo') && uploaded.length === 0) {
    throw new BadRequestError(t(app, 'photo_missing'));
  }
  // A real photo, even shrunk to 2048 px, weighs well over 10 KB: this rejects
  // icons, 1x1 pixels and empty images.
  const MIN_BYTES = 10 * 1024;
  if (uploaded.length > 0 && uploaded[0].size < MIN_BYTES) {
    throw new BadRequestError(t(app, 'photo_too_small'));
  }
}

/** Free wedding photos one guest may keep in the gallery (a guard against floods). */
const MAX_FREE_PHOTOS = 50;

/** How many free wedding photos (no card) the user has added. */
function countFreePhotos(app, userId) {
  return app.countRecords('photo_submissions', $dbx.exp("[[user]] = {:user} AND [[card]] = ''", { user: userId }));
}

module.exports = {
  findPhotoCard,
  drawScene,
  toDrawResponse,
  playerName,
  requireRealPhoto,
  countFreePhotos,
  MAX_FREE_PHOTOS,
};
