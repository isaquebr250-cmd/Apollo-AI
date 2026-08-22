import { AREAS } from '@shared/types';

import { brainStore, configStore } from '../stores';

export class NoteEditorModal {
  private element: HTMLElement | null = null;
  private currentNoteId: string | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.bindEvents();
  }

  open(noteId?: string) {
    this.currentNoteId = noteId || null;
    const modal = document.getElementById('modalOverlay');
    const title = document.getElementById('modalTitle');
    const note = noteId ? brainStore.getState().notes.find(n => n.id === noteId) : null;

    if (title) title.textContent = note ? 'EDITAR NOTA' : 'NOVA NOTA';
    (document.getElementById('m_title') as HTMLInputElement).value = note?.title || '';
    (document.getElementById('m_area') as HTMLSelectElement).value = note?.area || 'meta';
    (document.getElementById('m_body') as HTMLTextAreaElement).value = note?.body || '';
    (document.getElementById('m_del') as HTMLButtonElement).style.display = note ? 'inline-flex' : 'none';

    this.populateAreas();
    modal?.classList.add('show');
  }

  close() {
    document.getElementById('modalOverlay')?.classList.remove('show');
    this.currentNoteId = null;
  }

  private populateAreas() {
    const select = document.getElementById('m_area') as HTMLSelectElement;
    select.innerHTML = Object.entries(AREAS).map(([key, config]) => 
      `<option value="${key}">${config.label}</option>`
    ).join('');
  }

  private bindEvents() {
    const modal = document.getElementById('modalOverlay');
    const cancelBtn = document.getElementById('m_cancel');
    const saveBtn = document.getElementById('m_save');
    const delBtn = document.getElementById('m_del');

    cancelBtn?.addEventListener('click', () => this.close());
    modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });

    saveBtn?.addEventListener('click', () => {
      const title = (document.getElementById('m_title') as HTMLInputElement).value.trim();
      const area = (document.getElementById('m_area') as HTMLSelectElement).value;
      const body = (document.getElementById('m_body') as HTMLTextAreaElement).value.trim();

      if (!title || !body) return;

      window.dispatchEvent(new CustomEvent('apollo:saveNote', { 
        detail: { id: this.currentNoteId, area, title, body } 
      }));
      this.close();
    });

    delBtn?.addEventListener('click', () => {
      if (this.currentNoteId && confirm('Excluir esta nota?')) {
        window.dispatchEvent(new CustomEvent('apollo:deleteNote', { 
          detail: { id: this.currentNoteId } 
        }));
        this.close();
      }
    });
  }

  destroy() {}
}