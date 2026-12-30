import 'server-only';
import type { SupTeamStayDoor } from '@/lib/stay-doors/supTeam';
import { SHOP_GEAR_SCREENS, supplierScreen, type StayWords } from '@/lib/save-in-place';
import {
  cancelAdminMotion,
  inviteVendorTeamMember,
  proposeAdminMotion,
  removeVendorTeamMember,
  setVendorAgentServices,
  setVendorRoleNames,
  stepDownSelf,
  updateVendorTeamMember,
  voteAdminMotion,
} from '@/app/vendor-dashboard/team/actions';
import { inviteSentWords } from '@/lib/team-invites';
import { kind, type Door } from './_door';

/**
 * The Helpers screen lives on `/vendor-dashboard/team` and inside the Shop ⚙, which opens on the shop's own pages
 * (`SHOP_GEAR_SCREENS`; `lib/gear-return.server.ts` sends a save back to the page it was open on). Those pages must all
 * be named here: with only the Shop tab in the list, a save made in the ⚙ on Your details was FOLLOWED instead of read,
 * and the page rose twice over itself (shop walk, 25 Dec 2026). A refusal is `?error=<the sentence>`, which `helpers-view.tsx`
 * prints as given. Not a shop admin → bare `/vendor-dashboard`, signed out → `/login`: both navigate.
 */
const SUP_TEAM_WORDS: StayWords = {
  within: [supplierScreen('team'), supplierScreen('shop'), ...SHOP_GEAR_SCREENS.map(supplierScreen)],
  refuse: (q) => q.get('error'),
  note: (q) => (q.get('saved') === '1' ? 'Saved.' : q.get('invited') ? inviteSentWords(q.get('invited') ?? undefined) : null),
};
const supTeam = kind(SUP_TEAM_WORDS, false);
/**
 * Team › Roles — Save names lands back on `/vendor-dashboard/team/roles`; the d–h writes that ride the same action
 * (Keep · Give · Handled by ▾ · Adjust · Reset) land on Clients, Who gets new inquiries, or Team (their `return_to`).
 */
const ROLES_WITHIN = [supplierScreen('team/roles'), supplierScreen('team/roles/inquiries'), supplierScreen('customers'), supplierScreen('clients'), supplierScreen('team')];
const supTeamRoles = kind({ within: ROLES_WITHIN, refuse: (q) => q.get('error') }, false);

export const SUP_TEAM: Readonly<Record<SupTeamStayDoor, Door>> = {
  'supTeam.inviteVendorTeamMember': supTeam(inviteVendorTeamMember),
  'supTeam.updateVendorTeamMember': supTeam(updateVendorTeamMember),
  'supTeam.removeVendorTeamMember': supTeam(removeVendorTeamMember),
  'supTeam.setVendorAgentServices': supTeam(setVendorAgentServices),
  'supTeam.proposeAdminMotion': supTeam(proposeAdminMotion),
  'supTeam.voteAdminMotion': supTeam(voteAdminMotion),
  'supTeam.cancelAdminMotion': supTeam(cancelAdminMotion),
  'supTeam.stepDownSelf': supTeam(stepDownSelf),
  'supTeam.setVendorRoleNames': supTeamRoles(setVendorRoleNames),
};
