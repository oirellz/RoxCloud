import { supabase, isConfigured } from './supabase.js';
import { 
  showToast, showModal, promptInput, confirmDialog, showActionMenu, 
  escapeHtml, formatSize, formatDate, getFileIcon 
} from './ui-utils.js';
import { 
  getState, setState, resetState, getFilteredFiles, getFilteredFolders 
} from './state.js';
import {
  getCurrentUser, loadAllData, uploadFile, deleteFile, restoreFile, 
  renameFile, moveFile, getSignedUrl, createFolder, renameFolder, deleteFolder, 
  restoreFolder, toggleStar, loadDashboardStats, recordRecentOpen
} from './api.js';
import { setupUserMenu } from './profile.js';

const $ = id => document.getElementById(id);
const STORAGE_QUOTA_BYTES = 1024 ** 3;
let dashboardStats = null;
let dashboardStatsFailed = false;

// ============ Initialization ============

async function init() {
  if (!isConfigured) {
    showToast('Konfigurasikan Supabase di js/supabase.js terlebih dahulu', 'error');
    return;
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    setState({ currentUser: user });
    $('userEmail').textContent = user.email;
    $('avatar').textContent = (user.user_metadata?.full_name || user.email || 'U').slice(0, 1).toUpperCase();

    // Load all data
    renderLoadingSkeleton();
    await loadAllData();
    await refreshDashboardStats();
    
    // Setup event listeners
    setupNavigation();
    setupResponsiveSidebar();
    setupFileOperations();
    setupViewToggle();
    setupSearch();
    setupSort();
    setupFilter();
    setupUserMenu();
    
    // Initial render
    render();
  } catch (error) {
    const container = $('contentList');
    if (container) {
      container.innerHTML = '<div class="empty-state with-icon"><div class="icon">⚠️</div><h3>Gagal memuat data</h3><p>Periksa koneksi lalu muat ulang halaman.</p></div>';
      dashboardStats = null;
      dashboardStatsFailed = true;
      renderStats();
    }
    showToast('Error: ' + error.message, 'error');
    console.error(error);
  }
}

// ============ Navigation ============

function setupNavigation() {
  // View switching
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      switchView(view);
    });
  });

  // Create folder
  $('createFolderBtn').addEventListener('click', createFolderHandler);
}

function setupResponsiveSidebar() {
  const toggle = $('sidebarToggle');
  const backdrop = $('sidebarBackdrop');
  const sidebar = document.querySelector('.sidebar');
  if (!toggle || !backdrop || !sidebar) return;

  const closeSidebar = () => {
    sidebar.classList.remove('sidebar-open');
    backdrop.classList.remove('visible');
    toggle.setAttribute('aria-expanded', 'false');
  };

  toggle.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('sidebar-open');
    backdrop.classList.toggle('visible', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
  });
  backdrop.addEventListener('click', closeSidebar);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSidebar();
  });
  document.querySelectorAll('#sidebarNav [data-view]').forEach(button => {
    button.addEventListener('click', closeSidebar);
  });
}

async function refreshDashboardStats() {
  try {
    dashboardStats = await loadDashboardStats();
    dashboardStatsFailed = false;
    renderStats();
    return dashboardStats;
  } catch (error) {
    dashboardStats = null;
    dashboardStatsFailed = true;
    renderStats();
    showToast('Gagal memuat statistik dashboard: ' + error.message, 'error');
    console.error(error);
    return null;
  }
}

async function refreshDashboardData() {
  try {
    await loadAllData();
  } catch (error) {
    await refreshDashboardStats();
    throw error;
  }
  await refreshDashboardStats();
}

function switchView(view) {
  const state = getState();
  state.currentView = view;
  state.currentFolderId = null;
  state.folderPath = [];
  
  setState(state);

  // Update UI labels
  const labels = {
    'my-files': { title: 'My Drive', eyebrow: 'YOUR WORKSPACE', desc: 'Semua dokumen tersimpan dan tertata di sini.' },
    'starred': { title: 'Starred', eyebrow: 'FAVORITES', desc: 'File yang kamu tandai sebagai favorit.' },
    'recent': { title: 'Recent', eyebrow: 'RECENT FILES', desc: 'File yang baru-baru ini kamu buka.' },
    'trash': { title: 'Trash', eyebrow: 'RECENTLY DELETED', desc: 'File dan folder yang telah dihapus.' }
  };

  const label = labels[view];
  $('viewLabel').textContent = label.eyebrow;
  $('viewTitle').textContent = label.title;
  $('sectionTitle').textContent = label.title;
  $('sectionDesc').textContent = label.desc;

  // Update nav active state
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  // Hide folder-specific controls
  $('createFolderBtn').style.display = view === 'my-files' ? 'flex' : 'none';
  $('breadcrumbContainer').innerHTML = '';

  render();
}

// ============ File Operations ============

function setupFileOperations() {
  $('uploadBtn').addEventListener('click', () => $('fileInput').click());
  
  $('fileInput').addEventListener('change', e => {
    uploadFilesHandler([...e.target.files]);
    e.target.value = '';
  });

  // Drag and drop
  const dropZone = $('dropZone');
  dropZone.addEventListener('dragover', e => {
    e.preventDefault();
    dropZone.style.background = '#e6f3ed';
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.style.background = '';
  });

  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.style.background = '';
    uploadFilesHandler([...e.dataTransfer.files]);
  });
}

async function uploadFilesHandler(files) {
  const state = getState();
  if (state.isUploading) return;

  let stats = await refreshDashboardStats();
  if (!stats) {
    showToast('Upload dibatalkan karena kuota storage tidak dapat diverifikasi.', 'error');
    return;
  }

  setState({ isUploading: true });
  $('uploadBtn').disabled = true;
  let uploaded = 0;

  try {
    for (const file of files) {
      if (file.size > STORAGE_QUOTA_BYTES - stats.usedStorageBytes) {
        showToast(`${file.name}: ukuran file melebihi sisa kuota storage 1 GB.`, 'error');
        continue;
      }

      try {
        await uploadFile(file, state.currentFolderId);
        uploaded++;
        stats.usedStorageBytes += file.size;
        stats.totalFiles++;
        dashboardStats = stats;
        renderStats();
      } catch (error) {
        showToast(`${file.name}: ${error.message}`, 'error');
      }
    }

    if (uploaded > 0) {
      showToast(`${uploaded} file berhasil di-upload`, 'success');
    }
    try {
      await refreshDashboardData();
    } catch (error) {
      showToast('Gagal memperbarui dashboard setelah upload: ' + error.message, 'error');
    }
  } finally {
    setState({ isUploading: false });
    $('uploadBtn').disabled = false;
  }
}

async function createFolderHandler() {
  const name = await promptInput('Folder Baru', 'Nama folder:', '', 'Untitled');
  if (!name) return;

  try {
    const state = getState();
    await createFolder(name, state.currentFolderId);
    showToast('Folder berhasil dibuat', 'success');
    await refreshDashboardData();
    render();
  } catch (error) {
    showToast('Error: ' + error.message, 'error');
  }
}

// ============ Context Menu & Actions ============

async function showFileMenu(fileId, event) {
  event.stopPropagation();
  const state = getState();
  const file = state.files.find(f => f.id === fileId);
  if (!file) return;

  const isStarred = state.starredFileIds.has(fileId);
  const isDeleted = file.is_deleted;

  const actions = [];

  if (!isDeleted) {
    actions.push({ label: 'Preview', icon: '👁️', action: 'preview' });
    actions.push({ label: isStarred ? 'Unstar' : 'Star', icon: isStarred ? '★' : '☆', action: 'star' });
    actions.push({ label: 'Download', icon: '↓', action: 'download' });
    actions.push({ label: 'Rename', icon: '✎', action: 'rename' });
    actions.push({ label: 'Move', icon: '→', action: 'move' });
    actions.push({ divider: true });
    actions.push({ label: 'Delete', icon: '⌫', action: 'delete' });
  } else {
    actions.push({ label: 'Restore', icon: '↶', action: 'restore' });
    actions.push({ label: 'Delete Permanently', icon: '×', action: 'permanent-delete' });
  }

  const action = await showActionMenu(actions, event.pageX, event.pageY);
  
  if (action) {
    handleFileAction(action, fileId);
  }
}

async function showFolderMenu(folderId, event) {
  event.stopPropagation();
  const state = getState();
  const folder = state.folders.find(f => f.id === folderId);
  if (!folder) return;

  const isDeleted = folder.is_deleted;
  const actions = [];

  if (!isDeleted) {
    actions.push({ label: 'Open', icon: '→', action: 'open' });
    actions.push({ label: 'Rename', icon: '✎', action: 'rename' });
    actions.push({ divider: true });
    actions.push({ label: 'Delete', icon: '⌫', action: 'delete' });
  } else {
    actions.push({ label: 'Restore', icon: '↶', action: 'restore' });
    actions.push({ label: 'Delete Permanently', icon: '×', action: 'permanent-delete' });
  }

  const action = await showActionMenu(actions, event.pageX, event.pageY);
  
  if (action) {
    handleFolderAction(action, folderId);
  }
}

async function handleFileAction(action, fileId) {
  const state = getState();
  const file = state.files.find(f => f.id === fileId);
  if (!file) return;

  try {
    switch (action) {
      case 'preview':
        await recordRecentOpen(fileId);
        window.location.href = `preview.html?id=${encodeURIComponent(fileId)}`;
        break;

      case 'star':
        const starred = await toggleStar(fileId);
        if (starred) {
          state.starredFileIds.add(fileId);
          showToast('File ditambahkan ke favorit', 'success');
        } else {
          state.starredFileIds.delete(fileId);
          showToast('File dihapus dari favorit', 'success');
        }
        setState(state);
        render();
        break;

      case 'download':
        const url = await getSignedUrl(file.file_path);
        window.open(url, '_blank', 'noopener');
        break;

      case 'rename':
        const newName = await promptInput('Rename', 'Nama baru:', file.file_name);
        if (newName && newName !== file.file_name) {
          await renameFile(fileId, newName);
          showToast('File berhasil direname', 'success');
          await refreshDashboardData();
          render();
        }
        break;

      case 'move':
        await showMoveDialog(fileId);
        break;

      case 'delete':
        const confirm = await confirmDialog('Hapus File?', `Yakin hapus ${escapeHtml(file.file_name)}?`);
        if (confirm) {
          await deleteFile(fileId, false);
          showToast('File dipindahkan ke Trash', 'success');
          await refreshDashboardData();
          render();
        }
        break;

      case 'restore':
        await restoreFile(fileId);
        showToast('File dipulihkan', 'success');
        await refreshDashboardData();
        render();
        break;

      case 'permanent-delete':
        const permConfirm = await confirmDialog('Hapus Permanen?', `File akan dihapus selamanya: ${escapeHtml(file.file_name)}`);
        if (permConfirm) {
          await deleteFile(fileId, true);
          showToast('File dihapus permanen', 'success');
          await refreshDashboardData();
          render();
        }
        break;
    }
  } catch (error) {
    showToast('Error: ' + error.message, 'error');
  }
}

async function handleFolderAction(action, folderId) {
  const state = getState();
  const folder = state.folders.find(f => f.id === folderId);
  if (!folder) return;

  try {
    switch (action) {
      case 'open':
        openFolder(folderId, folder.name);
        break;

      case 'rename':
        const newName = await promptInput('Rename Folder', 'Nama baru:', folder.name);
        if (newName && newName !== folder.name) {
          await renameFolder(folderId, newName);
          showToast('Folder berhasil direname', 'success');
          await refreshDashboardData();
          render();
        }
        break;

      case 'delete':
        const confirm = await confirmDialog('Hapus Folder?', `Yakin hapus folder "${escapeHtml(folder.name)}" dan isinya?`);
        if (confirm) {
          await deleteFolder(folderId, false);
          showToast('Folder dipindahkan ke Trash', 'success');
          await refreshDashboardData();
          render();
        }
        break;

      case 'restore':
        await restoreFolder(folderId);
        showToast('Folder dipulihkan', 'success');
        await refreshDashboardData();
        render();
        break;

      case 'permanent-delete':
        const permConfirm = await confirmDialog('Hapus Permanen?', `Folder dan semua isinya akan dihapus selamanya`);
        if (permConfirm) {
          await deleteFolder(folderId, true);
          showToast('Folder dihapus permanen', 'success');
          await refreshDashboardData();
          render();
        }
        break;
    }
  } catch (error) {
    showToast('Error: ' + error.message, 'error');
  }
}

async function showMoveDialog(fileId) {
  const state = getState();
  const file = state.files.find(f => f.id === fileId);
  if (!file) return;

  const content = document.createElement('div');
  const folders = state.folders.filter(f => !f.is_deleted).map(f => ({
    id: f.id,
    name: f.name,
    level: 0
  }));

  folders.unshift({ id: null, name: 'Root', level: 0 });

  const select = document.createElement('select');
  select.className = 'modal-input';
  folders.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id || 'null';
    opt.textContent = (f.level > 0 ? '  '.repeat(f.level) : '') + f.name;
    select.appendChild(opt);
  });

  content.appendChild(select);

  const result = await showModal('Pindahkan File', content, [
    { label: 'Batal', value: false, className: 'btn-secondary' },
    { label: 'Pindahkan', value: true, className: 'primary' }
  ]);

  if (result) {
    const newFolderId = select.value === 'null' ? null : select.value;
    if (newFolderId !== file.folder_id) {
      await moveFile(fileId, newFolderId);
      showToast('File berhasil dipindahkan', 'success');
      await refreshDashboardData();
      render();
    }
  }
}

function openFolder(folderId, folderName) {
  const state = getState();
  state.currentFolderId = folderId;
  state.folderPath.push({ id: folderId, name: folderName });
  setState(state);
  renderBreadcrumb();
  render();
}

function goToFolder(folderId) {
  const state = getState();
  const idx = state.folderPath.findIndex(f => f.id === folderId);
  if (idx >= 0) {
    state.folderPath = state.folderPath.slice(0, idx + 1);
    state.currentFolderId = folderId;
  } else if (folderId === null) {
    state.currentFolderId = null;
    state.folderPath = [];
  }
  setState(state);
  renderBreadcrumb();
  render();
}

// ============ Rendering ============

function renderBreadcrumb() {
  const state = getState();
  const container = $('breadcrumbContainer');
  
  if (state.folderPath.length === 0) {
    container.innerHTML = '';
    return;
  }

  let html = '<div class="breadcrumb"><button class="breadcrumb-link">📁 Root</button>';
  
  for (const folder of state.folderPath) {
    html += `<span class="breadcrumb-sep">/</span><button class="breadcrumb-link" data-folder-id="${folder.id}">${escapeHtml(folder.name)}</button>`;
  }

  html += '</div>';
  container.innerHTML = html;

  // Add event listeners
  container.querySelector('button').addEventListener('click', () => goToFolder(null));
  container.querySelectorAll('[data-folder-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const folderId = btn.dataset.folderId;
      goToFolder(folderId);
    });
  });
}

function render() {
  renderBreadcrumb();
  renderContent();
  renderStats();
}

function renderLoadingSkeleton() {
  const container = $('contentList');
  container.className = 'file-list';
  container.innerHTML = Array.from({ length: 5 }, () => `
    <div class="skeleton-row" aria-hidden="true">
      <div class="file-name">
        <span class="skeleton skeleton-icon"></span>
        <span class="skeleton skeleton-text"></span>
      </div>
      <span class="skeleton skeleton-text sm"></span>
      <span class="skeleton skeleton-text sm"></span>
      <span class="skeleton skeleton-text sm"></span>
    </div>
  `).join('');
}

function renderStats() {
  const storageText = $('storageText');
  const storageInfo = $('storageInfo');
  const storageBar = $('storageBar');

  if (!dashboardStats) {
    $('fileCount').textContent = dashboardStatsFailed ? '—' : '…';
    $('folderCount').textContent = dashboardStatsFailed ? '—' : '…';
    storageText.textContent = dashboardStatsFailed ? 'Gagal memuat storage' : 'Memuat...';
    storageInfo.textContent = dashboardStatsFailed ? 'Periksa koneksi lalu muat ulang.' : 'Memuat penggunaan storage';
    storageBar.style.width = '0%';
    storageBar.parentElement.classList.remove('over-quota');
  } else {
    $('fileCount').textContent = dashboardStats.totalFiles.toLocaleString('id-ID');
    $('folderCount').textContent = dashboardStats.totalFolders.toLocaleString('id-ID');

    const percent = dashboardStats.usedStorageBytes / STORAGE_QUOTA_BYTES * 100;
    const percentLabel = percent === 0
      ? '0'
      : percent < 0.1
        ? '<0,1'
        : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(percent);
    storageText.textContent = `${formatStorageSize(dashboardStats.usedStorageBytes)} / 1 GB`;
    storageInfo.textContent = percent > 100
      ? `${percentLabel}% digunakan · kuota terlampaui`
      : `${percentLabel}% digunakan`;
    storageBar.style.width = `${Math.min(100, percent)}%`;
    storageBar.parentElement.classList.toggle('over-quota', percent > 100);
    storageBar.parentElement.setAttribute('role', 'progressbar');
    storageBar.parentElement.setAttribute('aria-valuemin', '0');
    storageBar.parentElement.setAttribute('aria-valuemax', '100');
    storageBar.parentElement.setAttribute('aria-valuenow', String(Math.min(100, percent)));
  }

  // Bulk selection button
  const selectedCount = document.querySelectorAll('.file-card.selected, .file-row.selected, .folder-row.selected').length;
  const bulkBtn = $('bulkDeleteBtn');
  if (selectedCount > 0) {
    bulkBtn.textContent = `Hapus ${selectedCount} item`;
    bulkBtn.style.display = 'inline-flex';
  } else {
    bulkBtn.style.display = 'none';
  }
}

function formatStorageSize(bytes) {
  const megabytes = bytes / (1024 ** 2);
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(megabytes)} MB`;
}

function getFolderContentsCount(folderId) {
  const { files, folders, currentView } = getState();
  const includeDeleted = currentView === 'trash';
  return {
    files: files.filter(file =>
      file.folder_id === folderId && (includeDeleted || !file.is_deleted)
    ).length,
    folders: folders.filter(folder =>
      folder.parent_id === folderId && (includeDeleted || !folder.is_deleted)
    ).length
  };
}

function formatFolderContentsCount(folderId) {
  const count = getFolderContentsCount(folderId);
  const fileLabel = `${count.files} file`;
  const folderLabel = `${count.folders} folder`;
  return `${fileLabel} · ${folderLabel}`;
}

function renderContent() {
  const state = getState();
  const viewMode = state.viewMode;

  const folders = getFilteredFolders();
  const files = getFilteredFiles();

  const container = $('contentList');

  if (folders.length === 0 && files.length === 0) {
    const hasFilter = state.searchQuery || state.filterType !== 'all';
    const message = hasFilter
      ? 'Tidak ada file yang cocok dengan pencarian atau filter.'
      : state.currentView === 'trash'
        ? 'Trash masih kosong.'
        : state.currentFolderId !== null
          ? 'Folder ini belum memiliki file atau subfolder.'
          : 'Belum ada file atau folder.';
    container.innerHTML = `<div class="empty-state with-icon"><div class="icon">📭</div><h3>${hasFilter ? 'Tidak ditemukan' : 'Kosong'}</h3><p>${message}</p></div>`;
    return;
  }

  if (viewMode === 'grid') {
    renderGridView(container, folders, files);
  } else {
    renderListView(container, folders, files);
  }

  // Attach event listeners
  attachContentListeners();
}

function renderListView(container, folders, files) {
  let html = '';

  folders.forEach(folder => {
    const isSelected = document.querySelector(`.folder-row[data-folder-id="${folder.id}"]`)?.classList.contains('selected');
    html += `
      <div class="folder-row ${isSelected ? 'selected' : ''}" data-folder-id="${folder.id}">
        <button type="button" class="select-checkbox ${isSelected ? 'checked' : ''}" data-folder-id="${folder.id}" aria-label="Pilih folder ${escapeHtml(folder.name)}" aria-pressed="${isSelected}"></button>
        <div class="file-name">
          <span class="folder-icon">📁</span>
          <div>
            <strong>${escapeHtml(folder.name)}</strong>
            <small>${formatFolderContentsCount(folder.id)}</small>
          </div>
        </div>
        <span class="muted">—</span>
        <span class="muted date">${formatDate(folder.created_at)}</span>
        <div class="file-actions">
          <button class="folder-menu-btn" data-folder-id="${folder.id}">⋮</button>
        </div>
      </div>
    `;
  });

  files.forEach(file => {
    const isStarred = getState().starredFileIds.has(file.id);
    const isSelected = document.querySelector(`.file-row[data-file-id="${file.id}"]`)?.classList.contains('selected');
    html += `
      <div class="file-row ${isSelected ? 'selected' : ''}" data-file-id="${file.id}">
        <button type="button" class="select-checkbox ${isSelected ? 'checked' : ''}" data-file-id="${file.id}" aria-label="Pilih file ${escapeHtml(file.file_name)}" aria-pressed="${isSelected}"></button>
        <div class="file-name">
          <span class="file-icon">${getFileIcon(file.mime_type, file.file_name)}</span>
          <div>
            <strong title="${escapeHtml(file.file_name)}">${escapeHtml(file.file_name)}</strong>
            <small>${escapeHtml(file.mime_type || 'File')}</small>
          </div>
        </div>
        <span class="muted">${formatSize(file.file_size)}</span>
        <span class="muted date">${formatDate(file.created_at)}</span>
        <div class="file-actions">
          <button class="star-btn ${isStarred ? 'starred' : ''}" data-file-id="${file.id}">★</button>
          <button class="file-menu-btn" data-file-id="${file.id}">⋮</button>
        </div>
      </div>
    `;
  });

  container.className = 'file-list';
  container.innerHTML = html;
}

function renderGridView(container, folders, files) {
  container.className = 'file-grid';
  let html = '';

  folders.forEach(folder => {
    const isSelected = document.querySelector(`.file-card[data-folder-id="${folder.id}"]`)?.classList.contains('selected');
    html += `
      <div class="file-card ${isSelected ? 'selected' : ''}" data-folder-id="${folder.id}">
        <button type="button" class="select-checkbox ${isSelected ? 'checked' : ''}" data-folder-id="${folder.id}" aria-label="Pilih folder ${escapeHtml(folder.name)}" aria-pressed="${isSelected}"></button>
        <button class="file-card-menu" data-folder-id="${folder.id}">⋮</button>
        <div class="file-card-icon">📁</div>
        <div class="file-card-name" title="${escapeHtml(folder.name)}">${escapeHtml(folder.name)}</div>
        <div class="file-card-meta">${formatFolderContentsCount(folder.id)}</div>
      </div>
    `;
  });

  files.forEach(file => {
    const isStarred = getState().starredFileIds.has(file.id);
    const isSelected = document.querySelector(`.file-card[data-file-id="${file.id}"]`)?.classList.contains('selected');
    html += `
      <div class="file-card ${isSelected ? 'selected' : ''}" data-file-id="${file.id}">
        <button type="button" class="select-checkbox ${isSelected ? 'checked' : ''}" data-file-id="${file.id}" aria-label="Pilih file ${escapeHtml(file.file_name)}" aria-pressed="${isSelected}"></button>
        <button class="file-card-menu" data-file-id="${file.id}">⋮</button>
        <button class="star-btn ${isStarred ? 'starred' : ''}" data-file-id="${file.id}" style="position: absolute; top: 40px; right: 10px; background: white; border-radius: 50%; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">★</button>
        <div class="file-card-icon">${getFileIcon(file.mime_type, file.file_name)}</div>
        <div class="file-card-name" title="${escapeHtml(file.file_name)}">${escapeHtml(file.file_name)}</div>
        <div class="file-card-meta">${formatSize(file.file_size)}</div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function attachContentListeners() {
  const canMoveFiles = getState().currentView === 'my-files';

  document.querySelectorAll('.file-row[data-file-id], .file-card[data-file-id]').forEach(fileElement => {
    fileElement.draggable = canMoveFiles;
    if (!canMoveFiles) return;

    fileElement.addEventListener('dragstart', event => {
      event.dataTransfer.setData('application/x-cloudspace-file-id', fileElement.dataset.fileId);
      event.dataTransfer.setData('text/plain', fileElement.dataset.fileId);
      event.dataTransfer.effectAllowed = 'move';
    });

    fileElement.addEventListener('dragend', () => {
      document.querySelectorAll('.drop-target').forEach(folder => folder.classList.remove('drop-target'));
    });
  });

  document.querySelectorAll('.folder-row[data-folder-id], .file-card[data-folder-id]').forEach(folderElement => {
    if (!canMoveFiles) return;
    enableFolderDrop(folderElement, folderElement.dataset.folderId);
  });

  if (canMoveFiles && getState().folderPath.length > 0) {
    const breadcrumbLinks = document.querySelectorAll('#breadcrumbContainer .breadcrumb-link');
    breadcrumbLinks.forEach(link => {
      enableFolderDrop(link, link.dataset.folderId || null);
    });
  }

  function enableFolderDrop(target, folderId) {
    target.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes('application/x-cloudspace-file-id')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      target.classList.add('drop-target');
    });

    target.addEventListener('dragleave', event => {
      if (!target.contains(event.relatedTarget)) {
        target.classList.remove('drop-target');
      }
    });

    target.addEventListener('drop', async event => {
      if (!event.dataTransfer.types.includes('application/x-cloudspace-file-id')) return;
      event.preventDefault();
      event.stopPropagation();
      target.classList.remove('drop-target');

      const fileId = event.dataTransfer.getData('application/x-cloudspace-file-id')
        || event.dataTransfer.getData('text/plain');
      const file = getState().files.find(item => item.id === fileId);
      if (!file || file.folder_id === folderId) return;

      try {
        await moveFile(fileId, folderId);
        showToast('File berhasil dipindahkan ke folder', 'success');
        await refreshDashboardData();
        render();
      } catch (error) {
        showToast('Gagal memindahkan file: ' + error.message, 'error');
      }
    });
  }

  // Folder open
  document.querySelectorAll('[data-folder-id]').forEach(el => {
    el.addEventListener('dblclick', (e) => {
      if (!e.target.closest('button')) {
        const folderId = el.dataset.folderId;
        const folder = getState().folders.find(f => f.id === folderId);
        if (folder && !folder.is_deleted) {
          openFolder(folderId, folder.name);
        }
      }
    });
  });

  // File menu
  document.querySelectorAll('.file-menu-btn[data-file-id], .file-card-menu[data-file-id]').forEach(btn => {
    btn.addEventListener('click', (e) => showFileMenu(btn.dataset.fileId, e));
  });

  // Folder menu
  document.querySelectorAll('.file-card-menu[data-folder-id], .folder-menu-btn[data-folder-id]').forEach(btn => {
    btn.addEventListener('click', (e) => showFolderMenu(btn.dataset.folderId, e));
  });

  // Star button
  document.querySelectorAll('.star-btn[data-file-id]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const fileId = btn.dataset.fileId;
      try {
        const starred = await toggleStar(fileId);
        const state = getState();
        if (starred) {
          state.starredFileIds.add(fileId);
        } else {
          state.starredFileIds.delete(fileId);
        }
        setState(state);
        render();
      } catch (error) {
        showToast('Error: ' + error.message, 'error');
      }
    });
  });

  // Selection checkbox
  document.querySelectorAll('.select-checkbox').forEach(checkbox => {
    checkbox.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = checkbox.closest('.file-row, .file-card, .folder-row');
      if (row) {
        const isSelected = row.classList.toggle('selected');
        checkbox.classList.toggle('checked', isSelected);
        checkbox.setAttribute('aria-pressed', String(isSelected));
        renderStats();
      }
    });
  });

  // Bulk delete button
  const bulkBtn = $('bulkDeleteBtn');
  if (bulkBtn && !bulkBtn.dataset.listenerAttached) {
    bulkBtn.dataset.listenerAttached = 'true';
    bulkBtn.addEventListener('click', async () => {
      const selected = document.querySelectorAll('.file-card.selected, .file-row.selected, .folder-row.selected');
      if (selected.length === 0) return;

      const fileIds = [];
      const folderIds = [];
      
      selected.forEach(el => {
        const checkbox = el.querySelector('.select-checkbox');
        if (!checkbox) return;
        if (checkbox.dataset.fileId) {
          fileIds.push(checkbox.dataset.fileId);
        } else if (checkbox.dataset.folderId) {
          folderIds.push(checkbox.dataset.folderId);
        }
      });

      const confirmed = await confirmDialog(
        'Konfirmasi Hapus',
        `Apakah Anda yakin ingin menghapus ${fileIds.length + folderIds.length} item?`
      );
      if (!confirmed) return;

      try {
        for (const fileId of fileIds) {
          await deleteFile(fileId);
        }
        for (const folderId of folderIds) {
          await deleteFolder(folderId);
        }
        showToast(`${fileIds.length + folderIds.length} item berhasil dihapus`, 'success');
        await refreshDashboardData();
        render();
      } catch (error) {
        showToast('Error: ' + error.message, 'error');
        try {
          await refreshDashboardData();
          render();
        } catch (refreshError) {
          console.error('Gagal memperbarui konten setelah penghapusan:', refreshError);
        }
      }
    });
  }
}

// ============ Search & Filter & Sort ============

function setupSearch() {
  $('searchInput').addEventListener('input', (e) => {
    const state = getState();
    state.searchQuery = e.target.value;
    setState(state);
    render();
  });
}

function setupSort() {
  $('sortSelect').addEventListener('change', (e) => {
    const state = getState();
    state.sortBy = e.target.value;
    setState(state);
    render();
  });
}

function setupFilter() {
  $('filterSelect').addEventListener('change', (e) => {
    const state = getState();
    state.filterType = e.target.value;
    setState(state);
    render();
  });
}

function setupViewToggle() {
  document.querySelectorAll('.view-toggle button').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.viewMode;
      const state = getState();
      state.viewMode = mode;
      setState(state);

      document.querySelectorAll('.view-toggle button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      render();
    });
  });
}

// Initialize on page load
window.addEventListener('DOMContentLoaded', init);
