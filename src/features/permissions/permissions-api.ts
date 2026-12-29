import { supabase } from '@/lib/supabase';

/** "Can edit" between the signed-in user and others, both ways. */
export type Care = {
  /** People who may change the signed-in user's medicines. */
  editors: string[];
  /** People whose medicines the signed-in user may change. */
  editable: string[];
};

/** Row level security returns only the pairs the signed-in user is part of. */
export async function fetchCare(viewerId: string): Promise<Care> {
  const { data, error } = await supabase
    .from('care_permissions')
    .select('owner_id, editor_id')
    .eq('can_edit', true);
  if (error) throw error;
  return {
    editors: data.filter((row) => row.owner_id === viewerId).map((row) => row.editor_id),
    editable: data.filter((row) => row.editor_id === viewerId).map((row) => row.owner_id),
  };
}

/** Lets `userId` change your medicines, or not. Only ever about your own. */
export async function setCanEdit(userId: string, canEdit: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_care_permission', {
    p_user_id: userId,
    p_can_edit: canEdit,
  });
  if (error) throw error;
}
