export class QuickChips {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    const chips = [
      'Como está o sistema?',
      'Próximo compromisso',
      'Ver e-mails',
      'Notícias do dia',
      'Bom dia',
      'Criar tarefa',
      'Registrar gasto',
      'Tempo de estudo'
    ];

    this.element.innerHTML = chips.map(chip => `
      <button class="quick-chip" data-chip="${this.escapeHtml(chip)}">${this.escapeHtml(chip)}</button>
    `).join('');

    this.element.querySelectorAll('.quick-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-chip') || '';
        window.dispatchEvent(new CustomEvent('apollo:quickChip', { detail: { text } }));
      });
    });
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  destroy() {}
}