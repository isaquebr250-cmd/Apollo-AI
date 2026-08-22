export class PanelNews {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">📰 RADAR DE NOTÍCIAS</div>
      <div id="noticiasAntennaWarn" class="antenna-warn" style="display:none;">ANTENA OFFLINE — rode <b>node server.js</b> num terminal na pasta do projeto e clique em ⟳.</div>
      <div id="noticiasContent">
        <div class="digest-empty">Nenhuma notícia carregada. Configure assuntos nas configurações.</div>
      </div>
    `;
  }

  destroy() {}
}