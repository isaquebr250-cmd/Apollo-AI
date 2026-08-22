import { useWebSocket, useSpeech } from '../hooks/useSpeech';
import { uiStore, configStore } from '../stores';

import { ActivationScreen } from './ActivationScreen';
import { BootScreen } from './BootScreen';
import { BrainBar } from './BrainBar';
import { Controls } from './Controls';
import { ErrorBar } from './ErrorBar';
import { FaceMode } from './FaceMode';
import { Graph } from './Graph';
import { HudConfigModal } from './HudConfigModal';
import { Legend } from './Legend';
import { Orb } from './Orb';
import { QuickChips } from './QuickChips';
import { SystemHUD } from './SystemHUD';
import { Transcript } from './Transcript';
import { PanelAgenda } from './PanelAgenda';
import { PanelCalendar } from './PanelCalendar';
import { PanelEmails } from './PanelEmails';
import { PanelNews } from './PanelNews';
import { PanelDigest } from './PanelDigest';
import { PanelTasks } from './PanelTasks';
import { PanelFinance } from './PanelFinance';
import { PanelStudies } from './PanelStudies';
import { PanelAgents } from './PanelAgents';
import { SettingsModal } from './SettingsModal';
import { NoteEditorModal } from './NoteEditorModal';
import { TabBar } from './TabBar';
import { TopBar } from './TopBar';

export class App {
  private root: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];

  mount(selector: string) {
    this.root = document.querySelector(selector);
    if (!this.root) throw new Error(`Root element ${selector} not found`);
    
    this.render();
    this.setupSubscriptions();
    this.setupEventListeners();
  }

  private render() {
    if (!this.root) return;
    
    this.root.innerHTML = `
      <!-- BOOT SCREEN -->
      <div id="boot">
        <div class="boot-title">A.P.O.L.L.O.</div>
        <div class="boot-rule"></div>
        <div class="boot-arc" id="bootArc">
          <div class="arc-seg s1"></div>
          <div class="arc-seg s2"></div>
          <div class="arc-seg s3"></div>
          <div class="arc-seg s4"></div>
          <div class="arc-seg s5"></div>
          <div class="arc-seg s6"></div>
          <div class="arc-core"></div>
        </div>
        <div class="boot-sync mono" id="bootSync">INICIALIZANDO REATOR ARC...</div>
        <div class="boot-ver mono">v6.0 · MODO TONY STARK</div>
      </div>

      <!-- ACTIVATION SCREEN -->
      <div id="activation">
        <div class="act-title">A.P.O.L.L.O.</div>
        <div class="act-sub">Just A Rather Very Intelligent System</div>
        <button id="activateBtn" class="iconbtn" style="width:auto;height:auto;padding:16px 34px;border-radius:var(--dl-radius);font-size:1rem;letter-spacing:.15em;font-weight:700;">
          ► ATIVAR SISTEMA
        </button>
        <div class="act-hint">CLIQUE PARA INICIAR</div>
      </div>

      <!-- MAIN APP -->
      <div id="app">
        <div class="topbar" id="topbar"></div>
        <div class="tabbar" id="tabbar"></div>
        <div class="main">
          <div class="panel show" id="assistentePanel">
            <div class="cc-grid" id="ccGrid"></div>
            <div class="brainbar" id="brainbar"></div>
            <div class="graph-wrap"><div id="graphContainer"></div></div>
            <div class="legend" id="legend"></div>
          </div>
          <div class="panel" id="agendaPanel"></div>
          <div class="panel" id="calendarioPanel"></div>
          <div class="panel" id="emailsPanel"></div>
          <div class="panel" id="noticiasPanel"></div>
          <div class="panel" id="digestPanel"></div>
          <div class="panel" id="tarefasPanel"></div>
          <div class="panel" id="financasPanel"></div>
          <div class="panel" id="estudosPanel"></div>
          <div class="panel" id="agentesPanel"></div>
        </div>
        <div class="sysbar" id="sysbar"></div>
      </div>

      <!-- MODALS -->
      <div id="modalOverlay"><div class="modal" id="noteModal"></div></div>
      <div id="settingsOverlay"></div>
      <div class="hud-config" id="hudConfigOverlay"></div>
      <div class="errbar" id="errbar"></div>
    `;

    // Mount child components
    this.mountComponents();
  }

  private mountComponents() {
    // Top bar
    const topbar = document.getElementById('topbar');
    if (topbar) new TopBar().mount(topbar);

    // Tab bar
    const tabbar = document.getElementById('tabbar');
    if (tabbar) new TabBar().mount(tabbar);

    // Assistente panel - HUD grid
    const ccGrid = document.getElementById('ccGrid');
    if (ccGrid) this.renderHUDGrid(ccGrid);

    // Brain bar
    const brainbar = document.getElementById('brainbar');
    if (brainbar) new BrainBar().mount(brainbar);

    // Graph
    const graphContainer = document.getElementById('graphContainer');
    if (graphContainer) new Graph().mount(graphContainer);

    // Legend
    const legend = document.getElementById('legend');
    if (legend) new Legend().mount(legend);

    // Panels
    const panels = [
      ['agendaPanel', PanelAgenda],
      ['calendarioPanel', PanelCalendar],
      ['emailsPanel', PanelEmails],
      ['noticiasPanel', PanelNews],
      ['digestPanel', PanelDigest],
      ['tarefasPanel', PanelTasks],
      ['financasPanel', PanelFinance],
      ['estudosPanel', PanelStudies],
      ['agentesPanel', PanelAgents]
    ] as const;

    panels.forEach(([id, Component]) => {
      const el = document.getElementById(id);
      if (el) new Component().mount(el);
    });

    // Modals
    const noteModal = document.getElementById('noteModal');
    if (noteModal) new NoteEditorModal().mount(noteModal);

    const settingsOverlay = document.getElementById('settingsOverlay');
    if (settingsOverlay) new SettingsModal().mount(settingsOverlay);

    const hudConfigOverlay = document.getElementById('hudConfigOverlay');
    if (hudConfigOverlay) new HudConfigModal().mount(hudConfigOverlay);

    // Boot and activation handled by event listeners
  }

  private renderHUDGrid(container: HTMLElement) {
    container.innerHTML = `
      <!-- LEFT COLUMN - SYSTEM TELEMETRY -->
      <div class="hud-col" id="hudLeft"></div>
      
      <!-- CENTER - ORB + CONVERSATION -->
      <div class="cc-center" id="hudCenter"></div>
      
      <!-- RIGHT COLUMN - STATUS PANELS -->
      <div class="hud-col" id="hudRight"></div>
    `;

    // Left column
    const left = document.getElementById('hudLeft');
    if (left) new SystemHUD('left').mount(left);

    // Center
    const center = document.getElementById('hudCenter');
    if (center) this.renderCenter(center);

    // Right column
    const right = document.getElementById('hudRight');
    if (right) new SystemHUD('right').mount(right);
  }

  private renderCenter(container: HTMLElement) {
    container.innerHTML = `
      <div class="orb-wrap" id="orbWrap">
        <div class="core"></div>
        <div class="orb-ring r1"></div>
        <div class="orb-ring r2"></div>
        <div class="coil"></div>
        <div class="coil c2"></div>
        <div class="orb"></div>
      </div>
      <div class="asst-name mono">A.P.O.L.L.O.</div>
      <div class="status mono" id="statusText">OCIOSO</div>
      <div class="transcript" id="transcript"></div>
      <div class="quick-chips" id="quickChips"></div>
      <div class="controls" id="controls"></div>
      <div class="hud-reply" id="hudReply" style="display:none;"></div>
      <div class="search-panel" id="searchPanel"></div>
    `;

    // Mount center components
    const orbWrap = document.getElementById('orbWrap');
    if (orbWrap) new Orb().mount(orbWrap);

    const transcript = document.getElementById('transcript');
    if (transcript) new Transcript().mount(transcript);

    const quickChips = document.getElementById('quickChips');
    if (quickChips) new QuickChips().mount(quickChips);

    const controls = document.getElementById('controls');
    if (controls) new Controls().mount(controls);
  }

  private setupSubscriptions() {
    // UI store - tab changes
    this.unsubscribes.push(uiStore.subscribe((state) => {
      this.updateActiveTab(state.activeTab);
      this.updateOrbState(state.orbState);
      this.updateActivation(state.isActivated);
    }));

    // Config store - API key changes
    this.unsubscribes.push(configStore.subscribe((state) => {
      this.updateApiKeyInput(state.anthropicKey);
    }));

    // Boot animation
    this.startBootSequence();
  }

  private setupEventListeners() {
    // Activate button
    const activateBtn = document.getElementById('activateBtn');
    activateBtn?.addEventListener('click', () => this.activate());

    // Power button
    const powerBtn = document.getElementById('powerBtn');
    powerBtn?.addEventListener('click', () => this.shutdown());

    // Gear button
    const gearBtn = document.getElementById('gearBtn');
    gearBtn?.addEventListener('click', () => this.openSettings());

    // Config button in controls
    const cfgBtn = document.getElementById('cfgBtn');
    cfgBtn?.addEventListener('click', () => this.openHudConfig());

    // Orb click - toggle listening
    const orbWrap = document.getElementById('orbWrap');
    orbWrap?.addEventListener('click', () => this.toggleListening());

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => this.handleKeydown(e));
  }

  private startBootSequence() {
    const boot = document.getElementById('boot');
    const activation = document.getElementById('activation');
    const app = document.getElementById('app');
    const sync = document.getElementById('bootSync');

    const steps = [
      'INICIALIZANDO REATOR ARC...',
      'VERIFICANDO SISTEMAS DE VIDA...',
      'CARREGANDO SECOND BRAIN...',
      'CONECTANDO ANTENA...',
      'CALIBRANDO SENSORES...',
      'PRONTO PARA ATIVAÇÃO'
    ];

    let step = 0;
    const interval = setInterval(() => {
      if (sync && step < steps.length) {
        sync.textContent = steps[step];
        step++;
      } else {
        clearInterval(interval);
        setTimeout(() => {
          boot?.classList.add('fade');
          setTimeout(() => {
            if (boot) boot.style.display = 'none';
            activation?.classList.add('show');
          }, 800);
        }, 500);
      }
    }, 800);
  }

  private activate() {
    const activation = document.getElementById('activation');
    const app = document.getElementById('app');
    
    activation?.classList.remove('show');
    setTimeout(() => {
      activation!.style.display = 'none';
      app?.classList.add('show');
      uiStore.setState({ isActivated: true });
      
      // Start listening after activation
      setTimeout(() => {
        const event = new CustomEvent('apollo:startListening');
        window.dispatchEvent(event);
      }, 500);
    }, 300);
  }

  private shutdown() {
    if (confirm('Desligar A.P.O.L.L.O.?')) {
      window.close();
    }
  }

  private openSettings() {
    const overlay = document.getElementById('settingsOverlay');
    overlay?.classList.add('show');
  }

  private openHudConfig() {
    const overlay = document.getElementById('hudConfigOverlay');
    overlay?.classList.add('show');
  }

  private toggleListening() {
    const event = new CustomEvent('apollo:toggleListening');
    window.dispatchEvent(event);
  }

  private handleKeydown(e: KeyboardEvent) {
    if (e.key === 'F') {
      e.preventDefault();
      FaceMode.toggle();
    }
    if (e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      this.shutdown();
    }
    if (e.key === 'Escape') {
      document.getElementById('settingsOverlay')?.classList.remove('show');
      document.getElementById('hudConfigOverlay')?.classList.remove('show');
      document.getElementById('modalOverlay')?.classList.remove('show');
    }
  }

  private updateActiveTab(tab: string) {
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('show'));
    document.querySelectorAll('.tabbtn').forEach(b => b.classList.remove('active'));
    
    const panel = document.getElementById(`${tab}Panel`);
    const btn = document.querySelector(`.tabbtn[data-tab="${tab}"]`);
    
    panel?.classList.add('show');
    btn?.classList.add('active');
  }

  private updateOrbState(state: string) {
    const wrap = document.getElementById('orbWrap');
    if (wrap) {
      wrap.classList.remove('listening', 'thinking', 'speaking');
      if (state !== 'idle') wrap.classList.add(state);
    }
    
    const statusText = document.getElementById('statusText');
    if (statusText) {
      const labels: Record<string, string> = {
        idle: 'OCIOSO',
        listening: 'OUVINDO',
        thinking: 'PROCESSANDO',
        speaking: 'FALANDO'
      };
      statusText.textContent = labels[state] || 'OCIOSO';
    }
  }

  private updateActivation(activated: boolean) {
    // Handled by orb state
  }

  private updateApiKeyInput(key: string) {
    const input = document.getElementById('apiKeyInput') as HTMLInputElement;
    if (input && key) input.value = key;
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
    this.unsubscribes = [];
  }
}