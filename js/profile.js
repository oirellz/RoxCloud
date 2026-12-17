// Profile management functionality

import { supabase } from './supabase.js';
import { showToast, promptInput } from './ui-utils.js';

export async function getUserProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;

  return {
    ...user,
    profile
  };
}

export async function updateProfile(fullName) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Tidak terautentikasi');

  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName })
    .eq('id', user.id).select('id').single();

  if (error) throw error;

  renderAccount(user, fullName);

  // Update user metadata
  const { error: authError } = await supabase.auth.updateUser({
    data: { full_name: fullName }
  });

  if (authError) throw authError;

  return true;
}

function accountName(user, profileName) {
  const metadata = user.user_metadata?.full_name;
  return profileName?.trim() || (typeof metadata === 'string' && metadata.trim()) || user.email?.split('@')[0] || '—';
}

export function renderAccount(user, profileName) {
  const name = accountName(user, profileName);
  const parts = name.split(/\s+/);
  const initials = parts.length > 1 ? [parts[0], parts.at(-1)] : parts;
  document.getElementById('avatar').textContent = initials.map(word => Array.from(word)[0]).join('').toUpperCase();
  document.getElementById('userName').textContent = name;
  document.getElementById('userEmail').textContent = user.email || '';
}

export function setupUserMenu() {
  const userMenuBtn = document.getElementById('userMenuBtn');
  const userMenu = document.getElementById('userMenu');
  const logoutMenuBtn = document.getElementById('logoutMenuBtn');
  const profileBtn = document.getElementById('profileBtn');

  if (!userMenuBtn || !userMenu) return;

  userMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isExpanded = userMenuBtn.getAttribute('aria-expanded') === 'true';
    userMenu.classList.toggle('hidden', isExpanded);
    userMenuBtn.setAttribute('aria-expanded', String(!isExpanded));
  });

  document.addEventListener('click', (e) => {
    if (!userMenu.contains(e.target) && e.target !== userMenuBtn) {
      userMenu.classList.add('hidden');
      userMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  if (logoutMenuBtn) {
    logoutMenuBtn.addEventListener('click', async () => {
      try {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
      } catch (error) {
        showToast('Error saat logout: ' + error.message, 'error');
      }
    });
  }

  if (profileBtn) {
    profileBtn.addEventListener('click', async () => {
      try {
        const user = await getUserProfile();
        if (!user) return;

        const fullName = await promptInput(
          'Profil Anda',
          'Nama lengkap:',
          accountName(user, user.profile?.full_name),
          'Nama Anda'
        );

        if (fullName !== null) {
          await updateProfile(fullName);
          showToast('Profil berhasil diperbarui', 'success');
        }
      } catch (error) {
        showToast('Error: ' + error.message, 'error');
      }
    });
  }
}
