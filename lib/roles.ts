import { supabase } from './auth';

// Small in-memory cache so the admin shell doesn't re-query user_roles on
// every navigation or duplicate auth event. The role rarely changes; the
// backend still enforces IsManager on every request, so this is only a UI hint.
const ROLE_TTL_MS = 60_000;
let roleCache: { userId: string; role: string | null; at: number } | null = null;

export const checkUserRole = async (userId: string): Promise<string | null> => {
  if (roleCache && roleCache.userId === userId && Date.now() - roleCache.at < ROLE_TTL_MS) {
    return roleCache.role;
  }
  try {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();

    if (error) {
      // If table doesn't exist or row not found, return null gracefully
      if (error.code === 'PGRST116' || error.code === '42P01') {
        roleCache = { userId, role: null, at: Date.now() };
        return null;
      }
      console.error('❌ Error fetching role:', error);
      return null;
    }

    const role = data?.role || null;
    roleCache = { userId, role, at: Date.now() };
    return role;
  } catch (err) {
    console.error('❌ Error checking role:', err);
    return null;
  }
};

export const isManager = async (userId: string): Promise<boolean> => {
  try {
    const role = await checkUserRole(userId);
    return role === 'manager';
  } catch (err) {
    console.error('❌ Error checking manager status:', err);
    return false;
  }
};

export const assignRole = async (userId: string, role: 'manager' | 'guest') => {
  try {
    // Use upsert to handle if row already exists
    const { error } = await supabase
      .from('user_roles')
      .upsert([{ user_id: userId, role }], { onConflict: 'user_id' });

    if (error) {
      console.error('❌ Error assigning role:', error);
      return false;
    }

    roleCache = { userId, role, at: Date.now() };
    return true;
  } catch (err) {
    console.error('❌ Error assigning role:', err);
    return false;
  }
};
