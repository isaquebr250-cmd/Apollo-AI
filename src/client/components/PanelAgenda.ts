export class PanelAgenda {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">📅 AGENDA <span class="sub">hoje + próximos 7 dias</span></div>
      <div id="agendaAntennaWarn" class="antenna-warn" style="display:none;">ANTENA OFFLINE — rode <b>node server.js</b> num terminal na pasta do projeto e clique em ⟳.</div>
      <div id="agendaContent">
        <div class="digest-empty">Nenhum evento agendado. Configure calendários nas configurações.</div>
      </div>
    `;
  }

  destroy() {}
}