export class BootScreen {
  private element: HTMLElement | null = null;
  private interval: NodeJS.Timeout | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.startBootSequence();
  }

  private startBootSequence() {
    const sync = document.getElementById('bootSync');
    const boot = document.getElementById('boot');
    const activation = document.getElementById('activation');
    const app = document.getElementById('app');

    const steps = [
      'INICIALIZANDO REATOR ARC...',
      'VERIFICANDO SISTEMAS DE VIDA...',
      'CARREGANDO SECOND BRAIN...',
      'CONECTANDO ANTENA...',
      'CALIBRANDO SENSORES...',
      'PRONTO PARA ATIVAÇÃO'
    ];

    let step = 0;
    this.interval = setInterval(() => {
      if (sync && step < steps.length) {
        sync.textContent = steps[step];
        step++;
      } else {
        this.finishBoot();
      }
    }, 800);
  }

  private finishBoot() {
    if (this.interval) clearInterval(this.interval);
    
    const boot = document.getElementById('boot');
    const activation = document.getElementById('activation');
    
    setTimeout(() => {
      boot?.classList.add('fade');
      setTimeout(() => {
        boot!.style.display = 'none';
        activation?.classList.add('show');
      }, 800);
    }, 500);
  }

  destroy() {
    if (this.interval) clearInterval(this.interval);
  }
}