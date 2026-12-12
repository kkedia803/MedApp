import { supabase } from '@/lib/supabase';

export type Group = { id: string; name: string };
export type Member = { userId: string; name: string; isAdmin: boolean; timezone: string };
export type Invite = { code: string; expiresAt: string; maxUses: number; uses: number };

/** Why a code cannot be used. */
export type InviteProblem = 'invalid' | 'expired' | 'used_up' | 'rate_limited';
export type InvitePreview = { status: 'valid' | 'member'; groupName: string } | { status: InviteProblem };
export type JoinResult = { status: 'joined' | 'member'; groupId: string } | { status: InviteProblem };

/** The signed-in user's groups; row level security hides all others. */
export async function fetchGroups(): Promise<Group[]> {
  const { data, error } = await supabase.from('groups').select('id, name').order('name');
  if (error) throw error;
  return data;
}

export async function fetchMembers(groupId: string): Promise<Member[]> {
  const { data, error } = await supabase
    .from('group_members')
    .select('user_id, role, profiles(display_name, timezone)')
    .eq('group_id', groupId);
  if (error) throw error;
  return data.map((row) => ({
    userId: row.user_id,
    name: row.profiles.display_name,
    isAdmin: row.role === 'admin',
    timezone: row.profiles.timezone,
  }));
}

export async function createGroup(name: string): Promise<Group> {
  const { data, error } = await supabase.rpc('create_group', { p_name: name });
  if (error) throw error;
  return { id: data.id, name: data.name };
}

/** One use, valid for 7 days (the database defaults). */
export async function createInvite(groupId: string): Promise<Invite> {
  const { data, error } = await supabase.rpc('create_invite', { p_group_id: groupId });
  if (error) throw error;
  return { code: data.code, expiresAt: data.expires_at, maxUses: data.max_uses, uses: data.uses };
}

export async function previewInvite(code: string): Promise<InvitePreview> {
  const { data, error } = await supabase.rpc('preview_invite', { p_code: code });
  if (error) throw error;
  const result = data as { status: InvitePreview['status']; group_name?: string };
  return result.status === 'valid' || result.status === 'member'
    ? { status: result.status, groupName: result.group_name ?? '' }
    : { status: result.status };
}

export async function joinGroup(code: string): Promise<JoinResult> {
  const { data, error } = await supabase.rpc('join_group', { p_code: code });
  if (error) throw error;
  const result = data as { status: JoinResult['status']; group_id?: string };
  return result.status === 'joined' || result.status === 'member'
    ? { status: result.status, groupId: result.group_id ?? '' }
    : { status: result.status };
}

export async function leaveGroup(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_group', { p_group_id: groupId });
  if (error) throw error;
}

/** Admins only; the database enforces it. */
export async function removeMember(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { p_group_id: groupId, p_user_id: userId });
  if (error) throw error;
}
