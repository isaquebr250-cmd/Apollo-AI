export class PanelFinance {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">💰 FINANÇAS <span class="sub">"gastei 40 reais no mercado"</span></div>
      <div id="financeGoalBar"></div>
      <div class="controls" style="max-width:640px;">
        <input id="financeInput" type="text" placeholder="Novo gasto (ex: 40 mercado)" />
        <button class="iconbtn" id="financeAddBtn" title="Adicionar">+</button>
      </div>
      <div id="financeChart" style="margin-top:14px;"></div>
      <div id="financeContent" style="margin-top:10px;"></div>
    `;
  }

  destroy() {}
}