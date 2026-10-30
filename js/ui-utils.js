// Utility functions for UI components (modals, toasts, confirmations)

export function showToast(message, type = 'info') {
  const existing = document.querySelector('.toast-container');
  if (existing) existing.remove();

  const container = document.createElement('div');
  container.className = 'toast-container';
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  
  container.appendChild(toast);
  document.body.appendChild(container);
  
  setTimeout(() => {
    toast.classList.add('toast-show');
  }, 10);
  
  setTimeout(() => {
    toast.classList.remove('toast-show');
    setTimeout(() => container.remove(), 300);
  }, 3000);
}

export function showModal(title, content, buttons = []) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    
    const header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = `<h3>${escapeHtml(title)}</h3>`;
    
    const body = document.createElement('div');
    body.className = 'modal-body';
    if (typeof content === 'string') {
      body.innerHTML = content;
    } else {
      body.appendChild(content);
    }
    
    const footer = document.createElement('div');
    footer.className = 'modal-footer';
    
    buttons.forEach(btn => {
      const button = document.createElement('button');
      button.className = `btn ${btn.className || ''}`;
      button.textContent = btn.label;
      button.onclick = () => {
        closeModal();
        resolve(btn.value);
      };
      footer.appendChild(button);
    });
    
    modal.appendChild(header);
    modal.appendChild(body);
    modal.appendChild(footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    
    function closeModal() {
      overlay.classList.add('modal-closing');
      setTimeout(() => overlay.remove(), 200);
    }
    
    overlay.onclick = (e) => {
      if (e.target === overlay) {
        closeModal();
        resolve(null);
      }
    };
    
    setTimeout(() => overlay.classList.add('modal-show'), 10);
  });
}

export function promptInput(title, label, defaultValue = '', placeholder = '') {
  const content = document.createElement('div');
  const labelEl = document.createElement('label');
  labelEl.className = 'modal-label';
  labelEl.textContent = label;
  
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'modal-input';
  input.value = defaultValue;
  input.placeholder = placeholder;
  
  content.appendChild(labelEl);
  content.appendChild(input);
  
  setTimeout(() => input.focus(), 100);
  
  return showModal(title, content, [
    { label: 'Batal', value: null, className: 'btn-secondary' },
    { label: 'Simpan', value: 'submit', className: 'primary' }
  ]).then(result => {
    if (result === 'submit') {
      const val = input.value.trim();
      return val || null;
    }
    return null;
  });
}

export function confirmDialog(title, message) {
  const content = document.createElement('div');
  content.innerHTML = `<p>${escapeHtml(message)}</p>`;
  
  return showModal(title, content, [
    { label: 'Batal', value: false, className: 'btn-secondary' },
    { label: 'Hapus', value: true, className: 'btn-danger' }
  ]);
}

export function showActionMenu(items, x, y) {
  return new Promise((resolve) => {
    const existing = document.querySelector('.action-menu');
    if (existing) existing.remove();
    
    const menu = document.createElement('div');
    menu.className = 'action-menu';
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    
    items.forEach(item => {
      if (item.divider) {
        const divider = document.createElement('div');
        divider.className = 'action-menu-divider';
        menu.appendChild(divider);
      } else {
        const btn = document.createElement('button');
        btn.className = 'action-menu-item';
        btn.innerHTML = `${item.icon || ''} <span>${escapeHtml(item.label)}</span>`;
        btn.onclick = () => {
          closeMenu();
          resolve(item.action);
        };
        menu.appendChild(btn);
      }
    });
    
    document.body.appendChild(menu);
    
    function closeMenu() {
      menu.remove();
    }
    
    const outsideClick = (e) => {
      if (!menu.contains(e.target)) {
        closeMenu();
        resolve(null);
        document.removeEventListener('click', outsideClick);
      }
    };
    
    setTimeout(() => {
      document.addEventListener('click', outsideClick);
    }, 10);
    
    // Adjust position if menu goes off-screen
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) {
      menu.style.left = (x - rect.width) + 'px';
    }
    if (rect.bottom > window.innerHeight) {
      menu.style.top = (y - rect.height) + 'px';
    }
  });
}

export function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

export function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;
  const days = Math.floor(diff / 86400000);
  
  if (days === 0) return 'Hari ini';
  if (days === 1) return 'Kemarin';
  if (days < 7) return `${days} hari lalu`;
  
  return date.toLocaleDateString('id-ID', { 
    day: 'numeric', 
    month: 'short', 
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined 
  });
}

export function getFileIcon(mimeType, fileName) {
  if (!mimeType) return '📄';
  
  if (mimeType.startsWith('image/')) return '🖼️';
  if (mimeType.startsWith('video/')) return '🎬';
  if (mimeType.startsWith('audio/')) return '🎵';
  if (mimeType === 'application/pdf') return '📕';
  if (mimeType.includes('word') || fileName?.endsWith('.docx')) return '📘';
  if (mimeType.includes('sheet') || fileName?.endsWith('.xlsx')) return '📊';
  if (mimeType.includes('presentation') || fileName?.endsWith('.pptx')) return '📙';
  if (mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('7z') || mimeType.includes('gzip') || fileName?.match(/\.(zip|rar|7z|gz|tar)$/i)) return '📦';
  if (mimeType.startsWith('text/')) return '📝';
  
  return '📄';
}

export function getFileTypeCategory(mimeType, fileName) {
  const type = (mimeType || '').toLowerCase();
  const file = (fileName || '').toLowerCase();
  
  if (type.startsWith('image/')) return 'images';
  if (type.startsWith('video/')) return 'videos';
  if (type.startsWith('audio/')) return 'audios';
  if (type === 'application/pdf' || type.includes('word') || type.includes('sheet') || type.includes('presentation') || file.match(/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt)$/)) return 'documents';
  if (type.includes('zip') || type.includes('rar') || type.includes('7z') || type.includes('gzip') || file.match(/\.(zip|rar|7z|gz|tar)$/)) return 'archives';
  
  return 'other';
}
