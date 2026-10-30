import { supabase, isConfigured } from './supabase.js';
import { showToast, formatSize, formatDate } from './ui-utils.js';
import { getCurrentUser, getSignedUrl, recordRecentOpen } from './api.js';

const $ = id => document.getElementById(id);

async function init() {
  if (!isConfigured) {
    showToast('Konfigurasikan Supabase terlebih dahulu', 'error');
    return;
  }

  const user = await getCurrentUser();
  if (!user) {
    window.location.href = 'index.html';
    return;
  }

  const id = new URLSearchParams(location.search).get('id');
  if (!id) {
    showToast('ID file tidak ditemukan', 'error');
    return;
  }

  try {
    const { data: file, error } = await supabase
      .from('files')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !file) {
      showToast('File tidak ditemukan atau tidak dapat diakses', 'error');
      return;
    }

    // Record as recently opened
    await recordRecentOpen(id);

    $('fileTitle').textContent = file.file_name;

    const url = await getSignedUrl(file.file_path, 300);
    const area = $('previewArea');
    const type = file.mime_type || '';

    let node;
    if (type === 'application/pdf') {
      node = document.createElement('iframe');
      node.src = url;
      node.style = 'width:100%;height:78vh;border:0;border-radius:12px';
    } else if (type.startsWith('image/')) {
      node = document.createElement('img');
      node.src = url;
      node.alt = file.file_name;
      node.style = 'display:block;max-width:100%;max-height:78vh;margin:20px auto;object-fit:contain;border-radius:12px';
    } else if (type.startsWith('video/')) {
      node = document.createElement('video');
      node.src = url;
      node.controls = true;
      node.style = 'display:block;max-width:100%;max-height:78vh;margin:20px auto;border-radius:12px';
    } else if (type.startsWith('text/')) {
      node = document.createElement('iframe');
      node.src = url;
      node.style = 'width:100%;height:78vh;border:0;border-radius:12px';
    } else if (type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
               type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
               type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
               type === 'application/msword' ||
               type === 'application/vnd.ms-excel' ||
               type === 'application/vnd.ms-powerpoint') {
      // Office documents - use Office Online Viewer
      node = document.createElement('iframe');
      node.src = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
      node.style = 'width:100%;height:78vh;border:0;border-radius:12px';
    } else {
      area.innerHTML = `
        <div class="empty-state with-icon">
          <div class="icon">📄</div>
          <h3>Preview tidak tersedia</h3>
          <p>File ini tidak dapat di-preview di browser.</p>
          <p style="margin-top:8px"><strong>${file.file_name}</strong></p>
          <p style="color:var(--muted);font-size:13px">${formatSize(file.file_size)} • ${formatDate(file.created_at)}</p>
          <a href="${url}" download="${file.file_name}" class="btn primary" style="margin-top:20px;display:inline-flex;text-decoration:none">Download File</a>
        </div>
      `;
      return;
    }

    area.innerHTML = '';
    area.appendChild(node);
  } catch (error) {
    showToast('Error: ' + error.message, 'error');
    console.error(error);
  }
}

window.addEventListener('DOMContentLoaded', init);
