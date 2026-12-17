// API operations for CloudSpace

import { supabase } from './supabase.js';
import { getState, setState } from './state.js';
import { showToast } from './ui-utils.js';

// ============ Auth ============

export async function getCurrentUser() {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user || null;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// ============ Files ============

export const STORAGE_QUOTA_BYTES = 1024 ** 3;

export async function fetchUploadLimit() {
  const { data, error } = await supabase.rpc('upload_limit_bytes');
  if (error) throw error;
  if (!Number.isSafeInteger(data) || data <= 0) throw new Error('Batas upload tidak tersedia');
  return data;
}

async function fetchOwnedRows(table, columns = '*') {
  const user = getState().currentUser;
  if (!user) throw new Error('Tidak terautentikasi');
  const rows = [];
  while (true) {
    const { data, error, count } = await supabase.from(table)
      .select(columns, { count: 'exact' }).eq('user_id', user.id)
      .order('id').range(rows.length, rows.length + 999);
    if (error) throw error;
    rows.push(...data);
    if (count !== null && rows.length >= count) return rows;
    if (!data.length) throw new Error('Data tidak lengkap');
  }
}

export const fetchFiles = () => fetchOwnedRows('files');
export const fetchFolders = () => fetchOwnedRows('folders');

export async function uploadFile(file, folderId, limit) {
  const user = getState().currentUser;
  if (!user) throw new Error('Tidak terautentikasi');
  
  if (!Number.isSafeInteger(limit) || file.size > limit) {
    throw new Error('Ukuran file melebihi batas upload');
  }

  const safe = file.name.replace(/[^\w.() -]/g, '_');
  const path = `${user.id}/${crypto.randomUUID()}-${safe}`;
  
  const { error: uploadError } = await supabase.storage
    .from('user-files')
    .upload(path, file, {
      upsert: false,
      contentType: file.type || 'application/octet-stream'
    });
  
  if (uploadError) throw uploadError;
  
  const { data, error: dbError } = await supabase
    .from('files')
    .insert({
      user_id: user.id,
      folder_id: folderId,
      file_name: file.name,
      file_path: path,
      file_size: file.size,
      mime_type: file.type || 'application/octet-stream'
    })
    .select()
    .single();
  
  if (dbError) {
    // Rollback - delete uploaded file
    await supabase.storage.from('user-files').remove([path]);
    throw dbError;
  }
  
  return data;
}

export async function changeTrash(kind, id, action) {
  async function request(operation) {
    const { data, error } = await supabase.rpc('change_trash', {
      item_kind: kind, item_id: id, operation
    });
    if (error) throw error;
    return data;
  }

  if (action === 'permanent-delete') {
    const paths = await request('prepare');
    const prefix = getState().currentUser.id + '/';
    if (!Array.isArray(paths) || paths.some(path => !path.startsWith(prefix))) {
      throw new Error('Lokasi file tidak valid');
    }
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from('user-files').remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    // Empty Storage responses can also mean a retry. The database verifies absence.
    action = 'finish';
  }
  if (await request(action) !== true) throw new Error('Operasi tidak terkonfirmasi');
}

export async function renameFile(fileId, newName) {
  const { error } = await supabase
    .from('files')
    .update({ file_name: newName })
    .eq('id', fileId);
  
  if (error) throw error;
}

export async function moveFile(fileId, newFolderId) {
  const { data, error } = await supabase
    .from('files')
    .update({ folder_id: newFolderId })
    .eq('id', fileId)
    .select('id')
    .single();
  
  if (error) throw error;
  
  return data;
}

export async function getSignedUrl(filePath, expiresIn = 60) {
  const { data, error } = await supabase.storage
    .from('user-files')
    .createSignedUrl(filePath, expiresIn);
  
  if (error) throw error;
  return data.signedUrl;
}

// ============ Folders ============

export async function createFolder(name, parentId = null) {
  const user = getState().currentUser;
  if (!user) throw new Error('Tidak terautentikasi');
  
  const { data, error } = await supabase
    .from('folders')
    .insert({
      user_id: user.id,
      name: name,
      parent_id: parentId
    })
    .select()
    .single();
  
  if (error) throw error;
  return data;
}

export async function renameFolder(folderId, newName) {
  const { error } = await supabase
    .from('folders')
    .update({ name: newName })
    .eq('id', folderId);
  
  if (error) throw error;
}

// ============ Starred ============

export async function fetchStarredFiles() {
  const rows = await fetchOwnedRows('starred_files', 'file_id');
  return rows.map(row => row.file_id);
}

export async function toggleStar(fileId) {
  const user = getState().currentUser;
  if (!user) throw new Error('Tidak terautentikasi');
  
  const state = getState();
  const isStarred = state.starredFileIds.has(fileId);
  
  if (isStarred) {
    const { error } = await supabase
      .from('starred_files')
      .delete()
      .eq('user_id', user.id)
      .eq('file_id', fileId).select('file_id').single();
    
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase
      .from('starred_files')
      .insert({ user_id: user.id, file_id: fileId });
    
    if (error) throw error;
    return true;
  }
}

// ============ Recent ============

export async function fetchRecentlyOpened() {
  const user = getState().currentUser;
  if (!user) return [];
  
  const { data, error } = await supabase
    .from('recently_opened')
    .select('file_id, opened_at')
    .eq('user_id', user.id)
    .order('opened_at', { ascending: false })
    .limit(50);
  
  if (error) throw error;
  return data || [];
}

export async function recordRecentOpen(fileId) {
  const user = getState().currentUser;
  if (!user) return;
  
  // Delete existing entry first
  await supabase
    .from('recently_opened')
    .delete()
    .eq('user_id', user.id)
    .eq('file_id', fileId);
  
  // Insert new entry
  const { error } = await supabase
    .from('recently_opened')
    .insert({ user_id: user.id, file_id: fileId });
  
  if (error) console.error('Failed to record recent open:', error);
}

// ============ Stats ============

export async function loadDashboardStats() {
  const user = getState().currentUser;
  if (!user) throw new Error('Tidak terautentikasi');

  const pageSize = 1000;
  let totalFiles = 0;
  let usedStorageBytes = 0;
  let offset = 0;
  let expectedFileCount = null;

  while (expectedFileCount === null || offset < expectedFileCount) {
    const { data, error, count } = await supabase
      .from('files')
      .select('file_size', { count: 'exact' })
      .eq('user_id', user.id)
      .eq('is_deleted', false)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (expectedFileCount === null) {
      if (count === null) throw new Error('Jumlah file tidak dapat dihitung');
      expectedFileCount = count;
      totalFiles = expectedFileCount;
    }

    const rows = data || [];
    for (const file of rows) {
      const fileSize = Number(file.file_size);
      if (!Number.isFinite(fileSize) || fileSize < 0) {
        throw new Error('Metadata ukuran file tidak valid');
      }
      usedStorageBytes += fileSize;
    }

    if (rows.length === 0 && offset < expectedFileCount) {
      throw new Error('Data statistik file tidak lengkap');
    }
    offset += rows.length;
  }

  const { count: totalFolders, error: folderError } = await supabase
    .from('folders')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('is_deleted', false);

  if (folderError) throw folderError;
  if (totalFolders === null) throw new Error('Jumlah folder tidak dapat dihitung');

  return {
    totalFiles,
    totalFolders,
    usedStorageBytes
  };
}

// ============ Data Loader ============

export async function loadAllData() {
  try {
    const [files, folders, starredIds, recentlyOpened] = await Promise.all([
      fetchFiles(),
      fetchFolders(),
      fetchStarredFiles(),
      fetchRecentlyOpened()
    ]);
    
    setState({
      files,
      folders,
      starredFileIds: new Set(starredIds),
      recentlyOpenedFiles: recentlyOpened
    });
    
    return { files, folders, starredIds, recentlyOpened };
  } catch (error) {
    showToast('Gagal memuat data: ' + error.message, 'error');
    throw error;
  }
}
