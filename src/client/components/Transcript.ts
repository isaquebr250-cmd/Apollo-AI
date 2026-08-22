import { transcriptStore } from '../stores';

export class Transcript {
  private element: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.subscribe();
  }

  private subscribe() {
    this.unsubscribes.push(transcriptStore.subscribe((messages) => {
      this.render();
    }));
  }

  private render() {
    if (!this.element) return;
    const messages = transcriptStore.getState();
    
    this.element.innerHTML = messages.slice(-6).map(msg => `
      <div class="line ${msg.who === 'user' ? 'user' : 'asst'}">
        <span class="who mono">${msg.who === 'user' ? 'VOCÊ' : 'A.P.O.L.L.O.'}</span>
        ${this.escapeHtml(msg.text)}
      </div>
    `).join('');
    
    // Auto-scroll
    this.element.scrollTop = this.element.scrollHeight;
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}