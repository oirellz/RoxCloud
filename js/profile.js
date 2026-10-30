// Profile management functionality

import { supabase } from './supabase.js';
import { showToast, showModal, promptInput } from './ui-utils.js';

export async function getUserProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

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
    .upsert({
      id: user.id,
      full_name: fullName,
      updated_at: new Date().toISOString()
    }, {
      onConflict: 'id'
    });

  if (error) throw error;

  // Update user metadata
  const { error: authError } = await supabase.auth.updateUser({
    data: { full_name: fullName }
  });

  if (authError) throw authError;

  return true;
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
          user.user_metadata?.full_name || user.email?.split('@')[0] || '',
          'Nama Anda'
        );

        if (fullName !== null) {
          await updateProfile(fullName);
          showToast('Profil berhasil diperbarui', 'success');
          
          // Update avatar
          const avatar = document.getElementById('avatar');
          if (avatar) {
            avatar.textContent = fullName.slice(0, 1).toUpperCase();
          }
        }
      } catch (error) {
        showToast('Error: ' + error.message, 'error');
      }
    });
  }
}
