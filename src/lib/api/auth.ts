import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { storageProvider } from '@/lib/storage';
import type { Profile } from '@/types/board';

export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
) {
  return supabase.auth.onAuthStateChange(callback);
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);
  return data.session;
}

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateMyDisplayName(userId: string, displayName: string) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ display_name: displayName.trim() })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateMyPassword(
  userId: string,
  newPassword: string,
  clearForcedFlag = true,
) {
  const { error: authErr } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (authErr) throw new Error(authErr.message);

  if (clearForcedFlag) {
    const { error: profileErr } = await supabase
      .from('profiles')
      .update({ must_change_password: false })
      .eq('id', userId);
    if (profileErr) throw new Error(profileErr.message);
  }
}

export async function uploadMyAvatar(
  workspaceId: string,
  userId: string,
  avatarBlob: Blob,
): Promise<Profile> {
  const path = `${workspaceId}/_avatars/${userId}.jpg`;
  await storageProvider.uploadDirect(path, avatarBlob, 'image/jpeg', true);

  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}
