export class PanelAgents {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">🛰 PAINEL DE AGENTES <span class="sub">constelação dos processos autônomos</span></div>
      <div class="agents-layout">
        <div class="agents-const-wrap">
          <div id="agentsConstContainer"></div>
        </div>
        <div class="agents-side">
          <div id="agentsSummary" class="agents-summary"></div>
          <div id="agentsDetail" class="agents-detail"><div class="digest-empty">Clique num agente pra ver os detalhes.</div></div>
          <div id="agentsList" class="agents-list"></div>
        </div>
      </div>
    `;
  }

  destroy() {}
}