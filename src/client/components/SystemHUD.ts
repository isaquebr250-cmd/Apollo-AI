import { uiStore, systemStore } from '../stores';

export class SystemHUD {
  private element: HTMLElement | null = null;
  private side: 'left' | 'right';
  private unsubscribes: Array<() => void> = [];

  constructor(side: 'left' | 'right') {
    this.side = side;
  }

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.subscribe();
    this.startClock();
  }

  private subscribe() {
    this.unsubscribes.push(systemStore.subscribe((stats) => {
      if (stats) this.updateStats(stats);
    }));

    this.unsubscribes.push(uiStore.subscribe((state) => {
      this.updateConnection(state.isActivated);
    }));
  }

  private render() {
    if (!this.element) return;

    if (this.side === 'left') {
      this.element.innerHTML = `
        <div class="hud-panel">
          <div class="hud-title">STATUS DO SISTEMA</div>
          <div class="hud-row"><span class="hud-dot ok" id="hudStatusDot"></span><span class="hud-state mono" id="hudStatusText">NORMAL</span></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">PROCESSAMENTO</div>
          <div class="hud-big mono" id="hudProc">IDLE</div>
          <div class="hud-bar"><i id="hudProcBar"></i></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">CPU</div>
          <div class="hud-big mono" id="hudCpu">--%</div>
          <div class="hud-bar"><i id="hudCpuBar"></i></div>
          <canvas class="hud-spark" id="hudCpuSpark" width="220" height="34"></canvas>
        </div>
        <div class="hud-panel">
          <div class="hud-title">GPU</div>
          <div class="hud-big mono" id="hudGpu">--%</div>
          <div class="hud-bar"><i id="hudGpuBar"></i></div>
          <div class="hud-sub mono" id="hudGpuName">—</div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">MEMÓRIA</div>
          <div class="hud-big mono" id="hudRam">-- GB</div>
          <div class="hud-sub mono" id="hudRamSub">—</div>
          <div class="hud-bar"><i id="hudRamBar"></i></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">DISCO</div>
          <div class="hud-big mono" id="hudDisk">--%</div>
          <div class="hud-sub mono" id="hudDiskSub">—</div>
          <div class="hud-bar"><i id="hudDiskBar"></i></div>
        </div>
      `;
    } else {
      this.element.innerHTML = `
        <div class="hud-panel hud-clockpanel">
          <div class="hud-title">HORA</div>
          <div class="hud-clock mono" id="hudClock">--:--:--</div>
          <div class="hud-sub mono" id="hudDate">—</div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">MICROFONE</div>
          <div class="hud-row"><span class="hud-dot" id="hudMicDot"></span><span class="hud-state mono" id="hudMic">PRONTO</span></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">REDE</div>
          <div class="hud-row"><span class="hud-dot ok" id="hudNetDot"></span><span class="hud-state mono" id="hudNet">—</span></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">CONEXÃO</div>
          <div class="hud-row"><span class="hud-dot" id="hudConnDot"></span><span class="hud-state mono" id="hudConn">VERIFICANDO</span></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">TEMPERATURA</div>
          <div class="hud-big mono" id="hudTemp">--°C</div>
          <div class="hud-bar"><i id="hudTempBar"></i></div>
        </div>
        <div class="hud-panel">
          <div class="hud-title">NOTIFICAÇÕES</div>
          <div class="hud-state mono" id="hudNotif">NENHUMA</div>
        </div>
      `;
    }
  }

  private updateStats(stats: any) {
    if (this.side === 'left') {
      const cpuEl = document.getElementById('hudCpu');
      const cpuBar = document.getElementById('hudCpuBar') as HTMLElement;
      const ramEl = document.getElementById('hudRam');
      const ramSub = document.getElementById('hudRamSub');
      const ramBar = document.getElementById('hudRamBar') as HTMLElement;
      const diskEl = document.getElementById('hudDisk');
      const diskSub = document.getElementById('hudDiskSub');
      const diskBar = document.getElementById('hudDiskBar') as HTMLElement;
      const gpuEl = document.getElementById('hudGpu');
      const gpuBar = document.getElementById('hudGpuBar') as HTMLElement;
      const gpuName = document.getElementById('hudGpuName');

      if (cpuEl) cpuEl.textContent = `${stats.cpu}%`;
      if (cpuBar) cpuBar.style.width = `${Math.min(100, stats.cpu)}%`;
      if (ramEl) ramEl.textContent = `${(stats.ramUsed / 1024).toFixed(1)} GB`;
      if (ramSub) ramSub.textContent = `${stats.ramUsed} / ${stats.ramTotal} MB`;
      if (ramBar) ramBar.style.width = `${(stats.ramUsed / stats.ramTotal) * 100}%`;
      
      const mainDisk = stats.disks?.[0];
      if (diskEl && mainDisk) diskEl.textContent = `${((mainDisk.total - mainDisk.free) / mainDisk.total * 100).toFixed(0)}%`;
      if (diskSub && mainDisk) diskSub.textContent = `${mainDisk.free} GB livres de ${mainDisk.total} GB`;
      if (diskBar && mainDisk) diskBar.style.width = `${((mainDisk.total - mainDisk.free) / mainDisk.total) * 100}%`;

      if (gpuEl) gpuEl.textContent = '--%';
      if (gpuBar) gpuBar.style.width = '0%';
      if (gpuName) gpuName.textContent = stats.gpuName || '—';
    }
  }

  private updateConnection(connected: boolean) {
    const connDot = document.getElementById('hudConnDot');
    const connText = document.getElementById('hudConn');
    const netDot = document.getElementById('hudNetDot');
    const netText = document.getElementById('hudNet');

    if (connDot && connText) {
      connDot.className = 'hud-dot ' + (connected ? 'ok' : 'bad');
      connText.textContent = connected ? 'CONECTADO' : 'DESCONECTADO';
    }
    if (netDot && netText) {
      netDot.className = 'hud-dot ok';
      netText.textContent = 'ONLINE';
    }
  }

  private startClock() {
    if (this.side !== 'right') return;
    
    const update = () => {
      const now = new Date();
      const clock = document.getElementById('hudClock');
      const date = document.getElementById('hudDate');
      
      if (clock) clock.textContent = now.toLocaleTimeString('pt-BR', { hour12: false });
      if (date) date.textContent = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    };
    
    update();
    setInterval(update, 1000);
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}