/// <reference path="../pb_data/types.d.ts" />

/**
 * An RSVP brings at most 3 people (was 10 on the server, 5 on the site): the
 * `guests` field max matches RSVP_MAX_GUESTS in src/config/wedding.ts, so a
 * request sent around the form is refused too. Existing RSVPs are not changed.
 */
const setMaxGuests = (app, max) => {
  const collection = app.findCollectionByNameOrId('rsvps');
  collection.fields.getByName('guests').max = max;
  app.save(collection);
};

migrate(
  (app) => setMaxGuests(app, 3),
  (app) => setMaxGuests(app, 10),
);
