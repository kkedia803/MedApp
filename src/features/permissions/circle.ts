// The people the signed-in user shares a group with, and what each may do. The database
// enforces the same rules; these only decide what a screen offers and says.

import { fetchMemberships, type Member, type Membership } from '@/features/groups/groups-api';

import { type Care, fetchCare } from './permissions-api';

export type Viewer = { id: string; name: string; timezone: string };

export type Person = Member & {
  /** Their memberships of the groups you are in too. */
  memberships: Membership[];
};

export type Circle = {
  viewerId: string;
  /** You first, then by name. You are there even with no group. */
  people: Person[];
  care: Care;
};

/** Whose data a screen is about: one person, a group's members, or both. */
export type Scope = { userId?: string; groupId?: string };

export function circleOf(viewer: Viewer, memberships: Membership[], care: Care): Circle {
  const people = new Map<string, Person>();
  people.set(viewer.id, {
    userId: viewer.id,
    name: viewer.name,
    timezone: viewer.timezone,
    isAdmin: false,
    memberships: [],
  });
  for (const membership of memberships) {
    const { userId, name, timezone, isAdmin } = membership;
    let person = people.get(userId);
    if (!person) {
      person = { userId, name, timezone, isAdmin, memberships: [] };
      people.set(userId, person);
    }
    person.memberships.push(membership);
  }
  return {
    viewerId: viewer.id,
    care,
    people: [...people.values()].sort(
      (a, b) =>
        Number(b.userId === viewer.id) - Number(a.userId === viewer.id) ||
        a.name.localeCompare(b.name),
    ),
  };
}

export async function loadCircle(viewer: Viewer): Promise<Circle> {
  const [memberships, care] = await Promise.all([fetchMemberships(), fetchCare(viewer.id)]);
  return circleOf(viewer, memberships, care);
}

export const personIn = (circle: Circle, userId: string) =>
  circle.people.find((person) => person.userId === userId);

/** Of one group, with whether each is its admin. */
export function membersOf(circle: Circle, groupId: string): Person[] {
  return circle.people.flatMap((person) => {
    const membership = person.memberships.find((each) => each.groupId === groupId);
    return membership ? [{ ...person, isAdmin: membership.isAdmin }] : [];
  });
}

/** The ids of everyone a scope covers. */
export function idsIn(circle: Circle, { userId, groupId }: Scope): string[] {
  const group = groupId ? membersOf(circle, groupId).map((person) => person.userId) : [];
  return [...new Set([...(userId ? [userId] : []), ...group])];
}

/** Their switch for a group; null when not chosen, undefined when they are not in it. */
export function shareOf(circle: Circle, userId: string, groupId: string): boolean | null | undefined {
  return personIn(circle, userId)?.memberships.find((each) => each.groupId === groupId)?.shares;
}

/** Whether you may change this person's medicines, where you can see them. */
export const mayEdit = (circle: Circle, ownerId: string) =>
  ownerId === circle.viewerId || circle.care.editable.includes(ownerId);

/** The owner's memberships of groups you are both in. */
function shared(circle: Circle, ownerId: string): Membership[] {
  const mine = new Set(personIn(circle, circle.viewerId)?.memberships.map((each) => each.groupId));
  return (personIn(circle, ownerId)?.memberships ?? []).filter((each) => mine.has(each.groupId));
}

/**
 * The groups (of those you are in) that see a medicine of `ownerId`. `home` is its home
 * group; left out, a medicine about to be added, whose home the server chooses the same way.
 */
export function groupsSeeing(circle: Circle, ownerId: string, home?: string | null): string[] {
  const groups = shared(circle, ownerId);
  const yes = groups.filter((each) => each.shares === true).map((each) => each.groupId);
  let at = home;
  if (at === undefined) {
    // A new one goes to a group shown everything, else the oldest not yet asked.
    if (yes.length > 0) return yes;
    at = groups.filter((each) => each.shares === null).sort((a, b) => a.joinedAt - b.joinedAt)[0]
      ?.groupId;
  }
  return groups
    .filter((each) => each.shares === true || (each.shares === null && each.groupId === at))
    .map((each) => each.groupId);
}

/** Whether you can add a medicine for them: allowed to, and you would see it. */
export function canAddFor(circle: Circle, ownerId: string): boolean {
  if (ownerId === circle.viewerId) return true;
  return mayEdit(circle, ownerId) && shared(circle, ownerId).some((each) => each.shares !== false);
}

/** "Ari", "Ari and Bea", "Ari, Bea and Cal". */
export function listNames(names: string[], and: string): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;
}
