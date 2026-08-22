import { configStore } from '../stores';

export class TopBar {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <span class="brand mono">A.P.O.L.L.O.</span>
      <input id="apiKeyInput" type="password" placeholder="Cole sua Anthropic API key (sk-ant-...)" />
      <button id="saveKeyBtn">SALVAR</button>
      <button id="gearBtn" title="Configurações">⚙<span class="badge" id="actionBadge">0</span></button>
      <button id="faceBtn" title="Tela FACE (atalho: F)">🛰 FACE</button>
      <button id="presentBtn" title="Modo apresentação">🎬</button>
      <button id="powerBtn" title="Desligar sistemas (atalho: D)">⏻</button>
    `;
  }

  private bindEvents() {
    const saveBtn = this.element?.querySelector('#saveKeyBtn');
    const input = this.element?.querySelector('#apiKeyInput') as HTMLInputElement;

    saveBtn?.addEventListener('click', () => {
      const key = input?.value.trim();
      if (key) {
        configStore.setState({ anthropicKey: key });
        window.dispatchEvent(new CustomEvent('apollo:apiKeySaved'));
      }
    });

    // Load saved key
    const savedKey = configStore.getState().anthropicKey;
    if (savedKey && input) input.value = savedKey;
  }

  destroy() {}
}