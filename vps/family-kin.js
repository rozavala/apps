/* ================================================================
   "Yourself and your own kids" — who a person may act for in a
   family-site app (vps/family-kin.js; Tenis and Navidad use it)

   A signed-in person may change their own entry and their own kids':
   roster members whose tree person is a child in a family where the
   person's tree person is the father or the mother (the tree index's
   `parents`), and who either do not sign in or are under the adult age
   on the app's reference day. The person's tree person is the one an
   admin set (the roster or an email link: `me.treeId`).

   A guest's host counts like a parent: the roster's `host` of a guest
   ("invitado", vps/family-site.js) may act for that guest, on the same
   terms (the guest does not sign in, or is under the adult age). Only
   the guest's own host: a host's host does not. The host is set by an
   admin, never by the tree.

   Residual risk, the same in every app that uses it: anyone signed in
   can edit the tree, so someone could make themselves a "parent" there.
   Each app keeps what that gives them small and visible to the
   organizer. The global FAMILY_PARENTS_ACT_FOR_KIDS switch (mayActFor in
   vps/family-site.js, for the sync buckets) stays off and is not this.
   ================================================================ */
'use strict';

const ADULT_AGE = 18;

/**
 * The roster ids `me` may act for.
 * @param {{ id: string, treeId?: string }} me
 * @param {Iterable<{ id: string, treeId?: string|null, parents: string[], signsIn: boolean, age: number|null, guest?: boolean, host?: string|null }>} people
 *   everyone on the roster, with their tree parents, their age on the app's day (null when unknown)
 *   and, for a guest, their host (a roster id)
 * @param {number} [adultAge] 18 unless the app says otherwise
 * @returns {Set<string>}
 */
function ownAndKids(me, people, adultAge) {
  const grown = typeof adultAge === 'number' ? adultAge : ADULT_AGE;
  const ids = new Set();
  for (const p of people) {
    if (p.id === me.id) { ids.add(p.id); continue; }
    const child = !!me.treeId && !!p.treeId && p.parents.includes(me.treeId);
    const hosted = !!p.guest && !!p.host && p.host === me.id;
    if (!child && !hosted) continue;
    if (!p.signsIn || (p.age !== null && p.age < grown)) ids.add(p.id);
  }
  return ids;
}

module.exports = { ownAndKids, ADULT_AGE };
