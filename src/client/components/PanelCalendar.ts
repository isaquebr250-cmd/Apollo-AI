export class PanelCalendar {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">🗓 CALENDAR SYSTEM <span class="sub" id="calSub"></span></div>
      <div class="cal-nav">
        <button class="cal-btn" id="calPrevYear" title="Ano anterior">◀◀</button>
        <button class="cal-btn" id="calPrevMonth" title="Mês anterior">◀</button>
        <div class="cal-head">
          <span id="calMonthYear"></span>
          <div class="cal-selects">
            <select id="calMonthSel" title="Ir para o mês"></select>
            <select id="calYearSel" title="Ir para o ano"></select>
          </div>
        </div>
        <button class="cal-btn" id="calNextMonth" title="Próximo mês">▶</button>
        <button class="cal-btn" id="calNextYear" title="Próximo ano">▶▶</button>
        <button class="cal-btn primary" id="calTodayBtn">HOJE</button>
      </div>
      <div class="cal-wrap">
        <div class="cal-main">
          <div id="calGrid"></div>
          <div id="calDayDetail"></div>
        </div>
        <div class="cal-side">
          <div class="cal-box glow"><div class="cal-box-title">▶ PRÓXIMO EVENTO</div><div id="calNext"></div></div>
          <div class="cal-box glow"><div class="cal-box-title">⏱ CONTAGEM REGRESSIVA</div><div id="calCountdown"></div></div>
          <div class="cal-box"><div class="cal-box-title">📊 RESUMO</div><div id="calSummary"></div></div>
          <div class="cal-box"><div class="cal-box-title">🎉 FERIADOS DO MÊS</div><div id="calHolidays"></div></div>
          <div class="cal-box"><div class="cal-box-title">🟦 LEGENDA</div><div id="calLegend"></div></div>
        </div>
      </div>
    `;
  }

  destroy() {}
}