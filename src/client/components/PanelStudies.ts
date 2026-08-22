export class PanelStudies {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">📚 ESTUDOS <span class="sub">"estudei 30 minutos de python"</span></div>
      <div id="studySuggestion"></div>
      <div class="controls" style="max-width:640px;">
        <input id="studyInput" type="text" placeholder="Registrar sessão (ex: 30 python)" />
        <button class="iconbtn" id="studyAddBtn" title="Adicionar">+</button>
      </div>
      <button id="studyQuizBtn" style="margin-top:10px;">🎯 ME TESTA SOBRE ISSO</button>
      <div id="quizContent"></div>
      <div id="studyContent" style="margin-top:14px;"></div>
    `;
  }

  destroy() {}
}