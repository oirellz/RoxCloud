import { getState } from './state.js';
import { changeTrash, moveFile, toggleStar } from './api.js';
import { getFileTypeCategory, showModal, showToast } from './ui-utils.js';

const $ = id => document.getElementById(id);
const selected = new Set();
let visible = [];
let busy = false;

function item(kind, row) {
  return { kind, row, key: kind + ':' + row.id };
}

export function clearSelection() {
  selected.clear();
}

export function updateSelection(folders, files) {
  visible = [...folders.map(row => item('folder', row)), ...files.map(row => item('file', row))];
  const keys = new Set(visible.map(entry => entry.key));
  for (const key of selected) if (!keys.has(key)) selected.delete(key);
  $('selectionBar').hidden = !visible.length;
  sync();
}

function sync() {
  const entries = visible.filter(entry => selected.has(entry.key));
  const count = entries.length;
  $('selectAll').checked = count > 0 && count === visible.length;
  $('selectAll').indeterminate = count > 0 && count < visible.length;
  $('bulkActions').hidden = !count;
  $('selectionCount').textContent = count + ' dipilih';
  const menu = $('bulkAction');
  menu.replaceChildren(new Option('Tindakan', ''));
  const { currentView, starredFileIds } = getState();
  if (currentView === 'trash') {
    if (!entries.some(entry => entry.row.purge_pending)) menu.add(new Option('Pulihkan', 'restore'));
    menu.add(new Option('Hapus permanen', 'permanent-delete'));
  } else {
    if (entries.every(entry => entry.kind === 'file')) {
      menu.add(new Option('Pindahkan', 'move'));
      if (entries.some(entry => !starredFileIds.has(entry.row.id))) menu.add(new Option('Tambah favorit', 'star'));
      if (entries.some(entry => starredFileIds.has(entry.row.id))) menu.add(new Option('Hapus favorit', 'unstar'));
    }
    menu.add(new Option('Pindah ke Trash', 'trash'));
  }
  for (const box of $('contentList').querySelectorAll('.select-checkbox')) {
    const key = box.dataset.fileId ? 'file:' + box.dataset.fileId : 'folder:' + box.dataset.folderId;
    box.checked = selected.has(key);
    box.parentElement.classList.toggle('selected', box.checked);
  }
}

export function setupSelection(refresh) {
  $('contentList').addEventListener('change', ({ target }) => {
    if (!target.matches('.select-checkbox')) return;
    const key = target.dataset.fileId ? 'file:' + target.dataset.fileId : 'folder:' + target.dataset.folderId;
    if (target.checked) selected.add(key);
    else selected.delete(key);
    sync();
  });
  function choose(type) {
    selected.clear();
    for (const { kind, key, row } of visible) {
      if (type === 'all' || type === kind ||
          (kind === 'file' && getFileTypeCategory(row.mime_type, row.file_name) === type)) selected.add(key);
    }
    sync();
  }
  $('selectAll').onchange = event => choose(event.target.checked ? 'all' : '');
  $('clearSelection').onclick = () => choose('');
  $('selectType').onchange = event => {
    choose(event.target.value);
    event.target.value = '';
  };
  $('bulkAction').onchange = event => {
    const action = event.target.value;
    event.target.value = '';
    if (action) runActions(action, visible.filter(entry => selected.has(entry.key)), refresh);
  };
}

// Group descendants under the highest selected ancestor, including indirect matches.
export function groupSelection(entries, folders) {
  const parents = new Map(folders.map(folder => [folder.id, folder.parent_id]));
  const chosen = new Map(entries.filter(e => e.kind === 'folder').map(e => [e.row.id, e]));
  const groups = new Map();
  for (const entry of entries) {
    let root = entry;
    let parent = entry.kind === 'file' ? entry.row.folder_id : entry.row.parent_id;
    const seen = new Set();
    while (parent) {
      if (seen.has(parent)) throw new Error('Struktur folder tidak valid');
      seen.add(parent);
      if (chosen.has(parent)) root = chosen.get(parent);
      parent = parents.get(parent);
    }
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(entry);
  }
  return groups;
}

export function runSingle(action, kind, row, refresh) {
  return runActions(action, [item(kind, row)], refresh);
}

const labels = {
  trash: 'Pindah ke Trash', restore: 'Pulihkan', 'permanent-delete': 'Hapus permanen',
  move: 'Pindahkan', star: 'Tambah favorit', unstar: 'Hapus favorit'
};

async function runActions(action, entries, refresh) {
  if (busy || !entries.length) return;
  busy = true;
  const state = getState();
  const permanent = action === 'permanent-delete';
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  try {
    const groups = groupSelection(entries, state.folders);
    const content = document.createElement('div');
    const target = document.createElement('select');
    if (action === 'move') {
      target.className = 'modal-input';
      target.add(new Option('Root', ''));
      for (const folder of state.folders) {
        if (!folder.is_deleted) target.add(new Option(folder.name, folder.id));
      }
      content.append(target);
    } else {
      const name = entries.length === 1 ? entries[0].row.file_name || entries[0].row.name : '';
      content.textContent = [name || 'Terapkan pada semua item yang dipilih?', entries.some(e => e.kind === 'folder') ? 'Termasuk seluruh isi folder.' : '',
        permanent ? 'File dan folder yang dihapus tidak dapat dipulihkan.' : ''].filter(Boolean).join(' ');
    }
    const confirmed = await showModal(labels[action] + ' · ' + entries.length + ' item?', content, [
      { label: 'Batal', value: false, className: 'btn-secondary' },
      { label: labels[action], value: true, className: permanent || action === 'trash' ? 'btn-danger' : 'primary' }
    ]);
    if (!confirmed) return;

    const failures = [];
    let completed = 0;
    let succeeded = 0;
    document.querySelector('main').inert = true;
    document.querySelector('.sidebar').inert = true;
    status.className = 'operation-progress';
    document.body.append(status);
    for (const [{ kind, row }, members] of groups) {
      status.textContent = 'Memproses ' + (completed + 1) + '/' + groups.size + '…';
      try {
        if (action === 'move') {
          await moveFile(row.id, target.value || null);
        } else if (action === 'star' || action === 'unstar') {
          if (state.starredFileIds.has(row.id) !== (action === 'star')) await toggleStar(row.id);
        } else {
          await changeTrash(kind, row.id, action);
        }
        succeeded += members.length;
        for (const member of members) selected.delete(member.key);
      } catch (error) {
        for (const member of members) selected.add(member.key);
        failures.push((row.name || row.file_name) + ': ' + error.message);
      }
      completed++;
    }
    sync();
    await refresh();
    const summary = succeeded + ' dari ' + entries.length + ' item berhasil';
    showToast(failures.length ? summary + '. Coba lagi. ' + failures.join('; ') : summary, failures.length ? 'error' : 'success');
  } catch (error) {
    showToast(error.message + '. Muat ulang untuk memeriksa status.', 'error');
  } finally {
    status.remove();
    document.querySelector('main').inert = false;
    document.querySelector('.sidebar').inert = false;
    busy = false;
  }
}
