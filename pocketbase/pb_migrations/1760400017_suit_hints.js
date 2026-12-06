/// <reference path="../pb_data/types.d.ts" />

/**
 * The letters hint of a suit (hearts, diamonds, clubs): a short text the
 * organisers write, shown to a guest under the secret phrase once they have
 * collected all the numbered cards of that suit (Ace to 10), to help them
 * find the person behind it. One record per suit.
 *
 * No API rules: pb_hooks/hints.pb.js reveals it only to the guests who
 * completed the suit, and pb_hooks/admin.pb.js lets the suit's organisers
 * change it.
 */
migrate(
  (app) => {
    const collection = new Collection({
      type: 'base',
      name: 'suit_hints',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'suit',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['hearts', 'diamonds', 'clubs'],
          presentable: true,
        },
        { name: 'text', type: 'text', max: 500 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_suit_hints_suit ON suit_hints (suit)'],
    });
    app.save(collection);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('suit_hints'));
  },
);
