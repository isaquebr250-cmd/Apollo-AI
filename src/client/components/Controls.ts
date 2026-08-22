export class Controls {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <button class="iconbtn" id="cfgBtn" title="Configurar automações">⚙</button>
      <button class="iconbtn" id="micBtn" title="Microfone">🎤</button>
      <input id="textInput" type="text" placeholder="ou digite e tecle Enter..." />
      <button class="iconbtn" id="stopBtn" title="Interromper fala">⏹</button>
    `;
  }

  private bindEvents() {
    const textInput = this.element?.querySelector('#textInput') as HTMLInputElement;
    const micBtn = this.element?.querySelector('#micBtn') as HTMLButtonElement;
    const stopBtn = this.element?.querySelector('#stopBtn') as HTMLButtonElement;

    textInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && textInput.value.trim()) {
        window.dispatchEvent(new CustomEvent('apollo:textCommand', { detail: { text: textInput.value.trim() } }));
        textInput.value = '';
      }
    });

    micBtn?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:toggleListening'));
    });

    stopBtn?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:stopSpeaking'));
    });
  }

  setMicActive(active: boolean) {
    const micBtn = this.element?.querySelector('#micBtn') as HTMLButtonElement;
    micBtn?.classList.toggle('active', active);
  }

  destroy() {}
}