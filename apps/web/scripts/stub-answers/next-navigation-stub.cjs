// The CommonJS twin of next-navigation-stub.mjs (see there).
const answer = (status, to) => Object.assign(new Error(status === 404 ? 'NEXT_NOT_FOUND' : 'NEXT_REDIRECT'), { stubAnswer: { status, to } });
exports.redirect = (url) => { throw answer(307, url); };
exports.permanentRedirect = (url) => { throw answer(308, url); };
exports.notFound = () => { throw answer(404, null); };
