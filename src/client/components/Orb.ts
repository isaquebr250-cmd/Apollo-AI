export class Orb {
  private element: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];

  mount(container: HTMLElement) {
    this.element = container;
    // Orb is already rendered in HTML, just need to add interaction
    container.addEventListener('click', () => this.onClick());
  }

  private onClick() {
    window.dispatchEvent(new CustomEvent('apollo:orbClick'));
  }

  setState(state: 'idle' | 'listening' | 'thinking' | 'speaking') {
    if (!this.element) return;
    this.element.classList.remove('listening', 'thinking', 'speaking');
    if (state !== 'idle') this.element.classList.add(state);
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}