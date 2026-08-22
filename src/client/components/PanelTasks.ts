export class PanelTasks {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div class="panel-title">✅ TAREFAS & LEMBRETES <span class="sub">"me lembra de X às HH:MM"</span></div>
      <div class="controls" style="max-width:640px;">
        <input id="taskInput" type="text" placeholder="Nova tarefa (ex: pagar conta às 18:00)" />
        <button class="iconbtn" id="taskAddBtn" title="Adicionar">+</button>
      </div>
      <div id="tarefasContent" style="margin-top:14px;"></div>
    `;
  }

  destroy() {}
}