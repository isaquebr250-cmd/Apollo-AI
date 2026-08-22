export class HudConfigModal {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="hud-config-card">
        <h3>CONFIGURAÇÕES HUD</h3>
        <div class="cfg-field">
          <label>OPACIDADE DO PAINEL</label>
          <input type="range" id="hudPanelOpacity" min="0.1" max="1" step="0.05" value="0.52">
        </div>
        <div class="cfg-field">
          <label>VELOCIDADE DAS ANIMAÇÕES</label>
          <input type="range" id="hudAnimSpeed" min="0.1" max="2" step="0.1" value="1">
        </div>
        <div class="cfg-field">
          <label>TEMA DE COR</label>
          <select id="hudTheme">
            <option value="classic">AZUL REATOR (Clássico)</option>
            <option value="green">VERDE MATRIX</option>
            <option value="amber">ÂMBAR STARK</option>
            <option value="violet">VIOLETA FRIDAY</option>
          </select>
        </div>
        <div class="cfg-field">
          <label>MOSTRAR SCANLINES</label>
          <label class="switch" style="margin-top:8px;">
            <input type="checkbox" id="hudScanlines" checked>
            <span class="slider-tog"></span>
          </label>
        </div>
        <div class="cfg-field">
          <label>MOSTRAR GRADE HEXAGONAL</label>
          <label class="switch" style="margin-top:8px;">
            <input type="checkbox" id="hudHexGrid" checked>
            <span class="slider-tog"></span>
          </label>
        </div>
        <div class="cfg-field">
          <label>MOSTRAR RETÍCULA NO ORBE</label>
          <label class="switch" style="margin-top:8px;">
            <input type="checkbox" id="hudReticle" checked>
            <span class="slider-tog"></span>
          </label>
        </div>
        <div class="cfg-actions">
          <button class="cfg-btn" id="hudConfigSave">SALVAR</button>
          <button class="cfg-btn ghost" id="hudConfigClose">FECHAR</button>
        </div>
      </div>
    `;
  }

  private bindEvents() {
    const closeBtn = this.element?.querySelector('#hudConfigClose');
    const saveBtn = this.element?.querySelector('#hudConfigSave');
    const overlay = document.getElementById('hudConfigOverlay');

    closeBtn?.addEventListener('click', () => overlay?.classList.remove('show'));
    overlay?.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('show'); });

    saveBtn?.addEventListener('click', () => {
      // Collect config and save
      const config = {
        panelOpacity: (this.element?.querySelector('#hudPanelOpacity') as HTMLInputElement).value,
        animSpeed: (this.element?.querySelector('#hudAnimSpeed') as HTMLInputElement).value,
        theme: (this.element?.querySelector('#hudTheme') as HTMLSelectElement).value,
        scanlines: (this.element?.querySelector('#hudScanlines') as HTMLInputElement).checked,
        hexGrid: (this.element?.querySelector('#hudHexGrid') as HTMLInputElement).checked,
        reticle: (this.element?.querySelector('#hudReticle') as HTMLInputElement).checked
      };
      localStorage.setItem('apollo_hud_config', JSON.stringify(config));
      this.applyConfig(config);
      overlay?.classList.remove('show');
    });

    // Load saved config
    this.loadConfig();
  }

  private loadConfig() {
    try {
      const saved = localStorage.getItem('apollo_hud_config');
      if (saved) this.applyConfig(JSON.parse(saved));
    } catch {}
  }

  private applyConfig(config: any) {
    const root = document.documentElement;
    if (config.panelOpacity) root.style.setProperty('--dl-card', `rgba(9, 24, 40, ${config.panelOpacity})`);
    if (config.animSpeed) root.style.setProperty('--dl-dur', `${0.22 / config.animSpeed}s`);
    // Theme switching would require more CSS variables
  }

  destroy() {}
}