/// <reference path="../pb_data/types.d.ts" />

/**
 * Free wedding photos: any logged-in guest can add photos of the day to the
 * gallery, besides the photo challenge ones. They live in the same
 * `photo_submissions` collection (one gallery feed, one set of thumbnails and
 * file protection), with no card, no scene: the gallery labels them with the
 * guest's name only.
 *
 * - `card` and `scene_text` become optional (a challenge row still always
 *   has both: pb_hooks/lib/photos.js sets them on every draw).
 * - One challenge row per (user, card) still, but any number of free photos:
 *   the unique index now skips the rows without a card.
 * - Created with the records API (createRule): only for oneself, with the
 *   photo and nothing else (the name is set by pb_hooks/photos.pb.js).
 * - A free photo cannot be edited, only deleted by its owner; a challenge
 *   photo can still be replaced, never deleted (it collected a card).
 */
const UNIQUE_INDEX = 'idx_photo_submissions_user_card';

const setUniqueIndex = (collection, definition) => {
  collection.indexes = [...collection.indexes.filter((index) => !index.includes(UNIQUE_INDEX)), definition];
};

const CHALLENGE_UPDATE_RULE = [
  'user = @request.auth.id',
  '@request.body.user:isset = false',
  '@request.body.card:isset = false',
  '@request.body.scene:isset = false',
  '@request.body.scene_text:isset = false',
  '@request.body.player:isset = false',
];

migrate(
  (app) => {
    const submissions = app.findCollectionByNameOrId('photo_submissions');
    submissions.fields.getByName('card').required = false;
    submissions.fields.getByName('scene_text').required = false;
    setUniqueIndex(
      submissions,
      `CREATE UNIQUE INDEX ${UNIQUE_INDEX} ON photo_submissions (user, card) WHERE card != ''`,
    );
    submissions.createRule = [
      '@request.auth.id != ""',
      '@request.body.user = @request.auth.id',
      '@request.body.card:isset = false',
      '@request.body.scene:isset = false',
      '@request.body.scene_text:isset = false',
      '@request.body.player:isset = false',
    ].join(' && ');
    submissions.updateRule = [...CHALLENGE_UPDATE_RULE, 'card != ""'].join(' && ');
    submissions.deleteRule = 'user = @request.auth.id && card = ""';
    app.save(submissions);
  },
  (app) => {
    // The free photos have no place in the old schema.
    app.db().newQuery("DELETE FROM photo_submissions WHERE card = ''").execute();
    const submissions = app.findCollectionByNameOrId('photo_submissions');
    submissions.fields.getByName('card').required = true;
    submissions.fields.getByName('scene_text').required = true;
    setUniqueIndex(submissions, `CREATE UNIQUE INDEX ${UNIQUE_INDEX} ON photo_submissions (user, card)`);
    submissions.createRule = null;
    submissions.updateRule = CHALLENGE_UPDATE_RULE.join(' && ');
    submissions.deleteRule = null;
    app.save(submissions);
  },
);
