export class PanelDigest {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">☀ MORNING DIGEST</div>
      <button id="digestBtnMain">GERAR DIGEST AGORA</button>
      <div id="digestContent"><div class="digest-empty">Nenhum digest gerado ainda hoje. Diga "bom dia" ou clique no botão acima.</div></div>
    `;
  }

  destroy() {}
}