export class ActivationScreen {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.bindEvents();
  }

  private bindEvents() {
    const activateBtn = this.element?.querySelector('#activateBtn');
    activateBtn?.addEventListener('click', () => {
      this.activate();
    });
  }

  private activate() {
    const activation = document.getElementById('activation');
    const app = document.getElementById('app');
    
    activation?.classList.remove('show');
    setTimeout(() => {
      activation!.style.display = 'none';
      app?.classList.add('show');
      
      // Dispatch activation event
      window.dispatchEvent(new CustomEvent('apollo:activated'));
    }, 300);
  }

  destroy() {}
}