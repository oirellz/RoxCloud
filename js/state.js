import { getFileTypeCategory } from './ui-utils.js';
// State manager for CloudSpace app

const state = {
  currentUser: null,
  currentView: 'my-files', // 'my-files', 'starred', 'recent', 'trash'
  currentFolderId: null, // null = root
  currentFolderName: null,
  folderPath: [], // array of {id, name} for breadcrumb
  viewMode: 'list', // 'list' or 'grid'
  
  // Data
  files: [],
  folders: [],
  starredFileIds: new Set(),
  recentlyOpenedFiles: [],
  
  // Loading states
  isLoading: false,
  isUploading: false,
  uploadProgress: 0,
  
  // Search & filter
  searchQuery: '',
  sortBy: 'newest', // 'newest', 'name', 'largest'
  filterType: 'all', // 'all', 'images', 'videos', 'documents', 'archives'
};

export function getState() {
  return { ...state };
}

export function setState(updates) {
  Object.assign(state, updates);
}

export function resetState() {
  state.currentView = 'my-files';
  state.currentFolderId = null;
  state.currentFolderName = null;
  state.folderPath = [];
  state.files = [];
  state.folders = [];
  state.starredFileIds = new Set();
  state.recentlyOpenedFiles = [];
  state.isLoading = false;
  state.isUploading = false;
  state.searchQuery = '';
}

export function getFilteredFiles() {
  let files = state.files.filter(file => state.currentView === 'trash' || !file.is_deleted);
  
  // Filter by view
  if (state.currentView === 'starred') {
    files = files.filter(f => state.starredFileIds.has(f.id));
  } else if (state.currentView === 'recent') {
    // Sort by recently opened
    const recentOrder = state.recentlyOpenedFiles.map(r => r.file_id);
    files = files.filter(f => recentOrder.includes(f.id));
    files.sort((a, b) => recentOrder.indexOf(a.id) - recentOrder.indexOf(b.id));
  } else if (state.currentView === 'trash') {
    files = files.filter(f => f.is_deleted);
  } else {
    // My Files - exclude deleted
    files = files.filter(f => !f.is_deleted);
    // Filter by current folder
    if (state.currentFolderId !== null) {
      files = files.filter(f => f.folder_id === state.currentFolderId);
    } else {
      // Root level - files without folder_id or null folder_id
      files = files.filter(f => !f.folder_id);
    }
  }
  
  // Filter by search query
  if (state.searchQuery) {
    const query = state.searchQuery.toLowerCase();
    files = files.filter(f => f.file_name.toLowerCase().includes(query));
  }
  
  if (state.filterType !== 'all') {
    files = files.filter(file => {
      const category = getFileTypeCategory(file.mime_type, file.file_name);
      return category === state.filterType || (state.filterType === 'documents' && category === 'pdf');
    });
  }

  // Sort files
  switch (state.sortBy) {
    case 'name':
      files.sort((a, b) => a.file_name.localeCompare(b.file_name));
      break;
    case 'largest':
      files.sort((a, b) => b.file_size - a.file_size);
      break;
    case 'newest':
    default:
      files.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  
  return files;
}

export function getFilteredFolders() {
  if (state.filterType !== 'all') return [];
  let folders = state.folders.filter(folder => folder.name.toLowerCase().includes(state.searchQuery.toLowerCase()));
  
  // Filter by view
  if (state.currentView === 'starred') {
    return []; // No folder in starred view
  } else if (state.currentView === 'recent') {
    return []; // No folder in recent view
  } else if (state.currentView === 'trash') {
    folders = folders.filter(f => f.is_deleted);
  } else {
    // My Files - exclude deleted
    folders = folders.filter(f => !f.is_deleted);
    // Filter by current folder
    if (state.currentFolderId !== null) {
      folders = folders.filter(f => f.parent_id === state.currentFolderId);
    } else {
      // Root level - folders without parent_id
      folders = folders.filter(f => !f.parent_id);
    }
  }
  
  // Sort by name
  folders.sort((a, b) => a.name.localeCompare(b.name));
  
  return folders;
}
