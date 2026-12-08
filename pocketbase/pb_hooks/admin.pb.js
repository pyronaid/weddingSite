/// <reference path="../pb_data/types.d.ts" />

/**
 * Admin endpoints used by the organisers' view of the site. Every handler
 * first checks that the user organises the suit concerned (`admin_suits`,
 * or a super admin); the sign-up code is for super admins only. Each one
 * writes only the fields it is meant to; the RSVPs are read only.
 *
 *   GET    /api/admin/suits/{suit}              cards with letter, riddle/solution (clubs), scenes (hearts)
 *   GET    /api/admin/suits/{suit}/hint         {text}: the letters hint (hearts, diamonds, clubs)
 *   PATCH  /api/admin/suits/{suit}/hint         {text} (empty: no hint)
 *   PATCH  /api/admin/cards/{cardId}            {letter?, riddle?, solution?}
 *   POST   /api/admin/cards/{cardId}/scenes     {text}       (numbered hearts)
 *   PATCH  /api/admin/scenes/{sceneId}          {text}
 *   DELETE /api/admin/scenes/{sceneId}
 *   POST   /api/admin/cards/{cardId}/questions  {text, answers: [{text, correct}]}   (diamonds)
 *   PATCH  /api/admin/questions/{questionId}    {text}
 *   DELETE /api/admin/questions/{questionId}
 *   POST   /api/admin/questions/{questionId}/answers  {text, correct?}
 *   PATCH  /api/admin/answers/{answerId}        {text?, correct?}   (correct: true moves the mark here)
 *   DELETE /api/admin/answers/{answerId}
 *   GET    /api/admin/guess/people              the people to find (spades), with one hint per spades card (10)
 *   POST   /api/admin/guess/people              {firstName, lastName, hints: [13 texts]}
 *   PATCH  /api/admin/guess/people/{personId}   {firstName, lastName, hints: [13 texts]}
 *   DELETE /api/admin/guess/people/{personId}   (refused once given to a player)
 *   GET    /api/admin/users?q=&page=            registered users, 20 per page, by name or e-mail (super admins)
 *   PATCH  /api/admin/users/{userId}            {adminSuits: [suits]} (super admins)
 *   GET    /api/admin/rsvps?q=&attending=&page= RSVPs, 20 per page, newest first, + headcount (super admins)
 *   GET    /api/admin/prints/riddles            clubs with the secret code of their poster (super admins)
 *   GET    /api/admin/prints/designs/{kind}     saved choices of a designer: logo, invitation, website (super admins)
 *   PUT    /api/admin/prints/designs/{kind}     {design}: saves them, last save wins (super admins)
 *   GET    /api/admin/settings                  {signupCode, superAdminSignupCode, gameEnabled}
 *   PATCH  /api/admin/settings                  {signupCode?, superAdminSignupCode?, gameEnabled?}
 */

routerAdd(
  'GET',
  '/api/admin/suits/{suit}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuitAdmin(e, e.request.pathValue('suit'));
    return e.json(200, { cards: admin.listSuit(e.app, e.request.pathValue('suit')) });
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'GET',
  '/api/admin/suits/{suit}/hint',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    const hints = require(`${__hooks}/lib/hints.js`);
    admin.requireSuitAdmin(e, e.request.pathValue('suit'));
    return e.json(200, { text: hints.getHint(e.app, e.request.pathValue('suit')) });
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/suits/{suit}/hint',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    const hints = require(`${__hooks}/lib/hints.js`);
    admin.requireSuitAdmin(e, e.request.pathValue('suit'));
    return e.json(200, { text: hints.setHint(e.app, e.request.pathValue('suit'), e.requestInfo().body.text) });
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/cards/{cardId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'card', e.request.pathValue('cardId'));
    return e.json(200, admin.updateCard(e.app, e.request.pathValue('cardId'), e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'POST',
  '/api/admin/cards/{cardId}/scenes',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'card', e.request.pathValue('cardId'));
    return e.json(200, admin.addScene(e.app, e.request.pathValue('cardId'), e.requestInfo().body.text));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/scenes/{sceneId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'scene', e.request.pathValue('sceneId'));
    return e.json(200, admin.updateScene(e.app, e.request.pathValue('sceneId'), e.requestInfo().body.text));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'DELETE',
  '/api/admin/scenes/{sceneId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'scene', e.request.pathValue('sceneId'));
    admin.deleteScene(e.app, e.request.pathValue('sceneId'));
    return e.noContent(204);
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'GET',
  '/api/admin/settings',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    const { gameEnabled, getSetting } = require(`${__hooks}/lib/settings.js`);
    admin.requireSuperAdmin(e);
    return e.json(200, {
      signupCode: getSetting(e.app, 'signup_code', ''),
      superAdminSignupCode: getSetting(e.app, 'superadmin_signup_code', ''),
      gameEnabled: gameEnabled(e.app),
    });
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/settings',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    const { checkSignupCodes, gameEnabled, getSetting, setSetting } = require(`${__hooks}/lib/settings.js`);
    admin.requireSuperAdmin(e);

    // Either code, or both: the one not sent stays as it is, and the pair is checked.
    const body = e.requestInfo().body;
    const read = (field, key) =>
      body[field] === undefined || body[field] === null ? getSetting(e.app, key, '') : String(body[field]).trim();
    const signupCode = read('signupCode', 'signup_code');
    const superAdminSignupCode = read('superAdminSignupCode', 'superadmin_signup_code');
    const problems = checkSignupCodes(signupCode, superAdminSignupCode);
    // Two codes the same: said on the one being changed.
    if (problems.superAdminSignupCode === 'signup_codes_same' && body.superAdminSignupCode === undefined) {
      delete problems.superAdminSignupCode;
      problems.signupCode = 'signup_codes_same';
    }
    if (Object.keys(problems).length > 0) {
      const { t } = require(`${__hooks}/lib/i18n.js`);
      const errors = {};
      for (const [field, key] of Object.entries(problems))
        errors[field] = new ValidationError(`validation_${key}`, t(e.app, key));
      throw new BadRequestError(t(e.app, 'check_fields'), errors);
    }
    setSetting(e.app, 'signup_code', signupCode);
    setSetting(e.app, 'superadmin_signup_code', superAdminSignupCode);
    // Open or close the game for the guests (organisers and super admins can always play).
    if (typeof body.gameEnabled === 'boolean') setSetting(e.app, 'game_enabled', body.gameEnabled ? 'true' : 'false');
    return e.json(200, { signupCode, superAdminSignupCode, gameEnabled: gameEnabled(e.app) });
  },
  $apis.requireAuth('users'),
);

// ---- Quiz (diamonds) ----

routerAdd(
  'POST',
  '/api/admin/cards/{cardId}/questions',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'card', e.request.pathValue('cardId'));
    return e.json(200, admin.addQuestion(e.app, e.request.pathValue('cardId'), e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/questions/{questionId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'question', e.request.pathValue('questionId'));
    return e.json(200, admin.updateQuestion(e.app, e.request.pathValue('questionId'), e.requestInfo().body.text));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'DELETE',
  '/api/admin/questions/{questionId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'question', e.request.pathValue('questionId'));
    admin.deleteQuestion(e.app, e.request.pathValue('questionId'));
    return e.noContent(204);
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'POST',
  '/api/admin/questions/{questionId}/answers',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'question', e.request.pathValue('questionId'));
    return e.json(200, admin.addAnswer(e.app, e.request.pathValue('questionId'), e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/answers/{answerId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'answer', e.request.pathValue('answerId'));
    return e.json(200, admin.updateAnswer(e.app, e.request.pathValue('answerId'), e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'DELETE',
  '/api/admin/answers/{answerId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireAdminOf(e, 'answer', e.request.pathValue('answerId'));
    return e.json(200, admin.deleteAnswer(e.app, e.request.pathValue('answerId')));
  },
  $apis.requireAuth('users'),
);

// ---- Guess who (spades) ----

routerAdd(
  'GET',
  '/api/admin/guess/people',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuitAdmin(e, 'spades');
    return e.json(200, { people: admin.listPeople(e.app) });
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'POST',
  '/api/admin/guess/people',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuitAdmin(e, 'spades');
    return e.json(200, admin.addPerson(e.app, e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/guess/people/{personId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuitAdmin(e, 'spades');
    return e.json(200, admin.updatePerson(e.app, e.request.pathValue('personId'), e.requestInfo().body));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'DELETE',
  '/api/admin/guess/people/{personId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuitAdmin(e, 'spades');
    admin.deletePerson(e.app, e.request.pathValue('personId'));
    return e.noContent(204);
  },
  $apis.requireAuth('users'),
);

// ---- Registered users: the super admins assign the suits ----

routerAdd(
  'GET',
  '/api/admin/users',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    const query = e.requestInfo().query;
    return e.json(200, admin.listUsers(e.app, query.q || '', query.page || '1'));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PATCH',
  '/api/admin/users/{userId}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    return e.json(200, admin.setUserSuits(e.app, e.request.pathValue('userId'), e.requestInfo().body.adminSuits));
  },
  $apis.requireAuth('users'),
);

// ---- RSVPs: the super admins read the replies ----

routerAdd(
  'GET',
  '/api/admin/rsvps',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    const query = e.requestInfo().query;
    return e.json(200, admin.listRsvps(e.app, query.q || '', query.attending || '', query.page || '1'));
  },
  $apis.requireAuth('users'),
);

// ---- Prints: the codes of the clubs posters ----

routerAdd(
  'GET',
  '/api/admin/prints/riddles',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    return e.json(200, { cards: admin.riddleCodes(e.app) });
  },
  $apis.requireAuth('users'),
);

// ---- Prints: the designers' choices, saved as the super admins edit them ----

routerAdd(
  'GET',
  '/api/admin/prints/designs/{kind}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    return e.json(200, admin.getPrintDesign(e.app, e.request.pathValue('kind')));
  },
  $apis.requireAuth('users'),
);

routerAdd(
  'PUT',
  '/api/admin/prints/designs/{kind}',
  (e) => {
    const admin = require(`${__hooks}/lib/admin.js`);
    admin.requireSuperAdmin(e);
    const body = e.requestInfo().body;
    return e.json(200, admin.savePrintDesign(e.app, e.request.pathValue('kind'), body.design, e.auth.id));
  },
  $apis.requireAuth('users'),
);
