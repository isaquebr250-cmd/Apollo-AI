export class ErrorBar {
  private element: HTMLElement | null = null;
  private hideTimeout: NodeJS.Timeout | null = null;

  mount(container: HTMLElement) {
    this.element = container;
  }

  show(message: string, type: 'error' | 'info' | 'success' = 'error', duration = 5000) {
    if (!this.element) return;
    
    this.element.textContent = message;
    this.element.className = `errbar show ${type}`;
    
    if (this.hideTimeout) clearTimeout(this.hideTimeout);
    this.hideTimeout = setTimeout(() => this.hide(), duration);
  }

  hide() {
    if (!this.element) return;
    this.element.classList.remove('show');
    if (this.hideTimeout) clearTimeout(this.hideTimeout);
  }

  destroy() {
    if (this.hideTimeout) clearTimeout(this.hideTimeout);
  }
}