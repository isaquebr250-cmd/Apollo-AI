export class PanelEmails {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">✉ E-MAILS <span class="sub" id="emailsSub"></span></div>
      <div id="emailsAntennaWarn" class="antenna-warn" style="display:none;">ANTENA OFFLINE — rode <b>node server.js</b> num terminal na pasta do projeto e clique em ⟳.</div>
      <div id="emailsContent">
        <div class="digest-empty">Nenhum e-mail carregado. Configure contas nas configurações.</div>
      </div>
    `;
  }

  destroy() {}
}