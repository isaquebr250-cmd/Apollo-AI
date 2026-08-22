import { brainStore } from '../stores';

export class BrainBar {
  private element: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.subscribe();
    this.bindEvents();
  }

  private subscribe() {
    this.unsubscribes.push(brainStore.subscribe(() => this.render()));
  }

  private render() {
    if (!this.element) return;
    const { notes, relations } = brainStore.getState();
    const areas = new Set(notes.map(n => n.area)).size;
    
    this.element.innerHTML = `
      <span class="b-title mono">🧠 SECOND BRAIN</span>
      <span class="b-sub">memória viva do senhor</span>
      <span class="spacer"></span>
      <span class="b-count mono" id="brainCount">${notes.length} notas · ${areas} áreas</span>
      <button class="smallbtn" id="addNoteBtn" title="Nova nota">+</button>
      <button class="smallbtn" id="reloadBtn" title="Recarregar">⟳</button>
    `;
  }

  private bindEvents() {
    this.element?.querySelector('#addNoteBtn')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:newNote'));
    });
    
    this.element?.querySelector('#reloadBtn')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:reloadBrain'));
    });
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}