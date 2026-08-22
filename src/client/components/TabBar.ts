import { uiStore } from '../stores';

export class TabBar {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
    this.subscribe();
  }

  private render() {
    if (!this.element) return;
    
    const tabs = [
      { id: 'assistente', label: '🧠 ASSISTENTE' },
      { id: 'agenda', label: '📅 AGENDA' },
      { id: 'calendario', label: '🗓 CALENDÁRIO' },
      { id: 'emails', label: '✉ E-MAILS', badge: 'tabEmailBadge' },
      { id: 'noticias', label: '📰 NOTÍCIAS' },
      { id: 'digest', label: '☀ DIGEST' },
      { id: 'tarefas', label: '✅ TAREFAS', badge: 'tabTaskBadge' },
      { id: 'financas', label: '💰 FINANÇAS' },
      { id: 'estudos', label: '📚 ESTUDOS' },
      { id: 'agentes', label: '🛰 AGENTES', badge: 'tabAgentBadge' }
    ];

    this.element.innerHTML = tabs.map(tab => `
      <button class="tabbtn ${tab.id === 'assistente' ? 'active' : ''}" data-tab="${tab.id}">
        ${tab.label}
        ${tab.badge ? `<span class="badge" id="${tab.badge}">0</span>` : ''}
      </button>
    `).join('');
  }

  private bindEvents() {
    this.element?.querySelectorAll('.tabbtn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        if (tab) uiStore.setState({ activeTab: tab as any });
      });
    });
  }

  private subscribe() {
    uiStore.subscribe((state) => {
      this.element?.querySelectorAll('.tabbtn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-tab') === state.activeTab);
      });
    });
  }

  updateBadge(tabId: string, count: number) {
    const badge = this.element?.querySelector(`#tab${tabId.charAt(0).toUpperCase() + tabId.slice(1)}Badge`) as HTMLElement;
    if (badge) {
      badge.textContent = count.toString();
      badge.classList.toggle('show', count > 0);
    }
  }

  destroy() {}
}