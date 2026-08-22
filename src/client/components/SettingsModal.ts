import { AREAS } from '@shared/types';

import { brainStore, configStore } from '../stores';

export class SettingsModal {
  private element: HTMLElement | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
  }

  private render() {
    if (!this.element) return;
    const config = configStore.getState();
    
    this.element.innerHTML = `
      <div class="modal settings-modal">
        <h3 class="mono">⚙ CONFIGURAÇÕES</h3>
        <div class="set-tabs">
          <button class="set-tabbtn active" data-set="voz">VOZ</button>
          <button class="set-tabbtn" data-set="agenda">AGENDA</button>
          <button class="set-tabbtn" data-set="calendario">CALENDÁRIO</button>
          <button class="set-tabbtn" data-set="emails">E-MAILS</button>
          <button class="set-tabbtn" data-set="noticias">NOTÍCIAS</button>
          <button class="set-tabbtn" data-set="motor">MOTOR</button>
          <button class="set-tabbtn" data-set="automacao">AUTOMAÇÃO</button>
          <button class="set-tabbtn" data-set="telegram">TELEGRAM</button>
          <button class="set-tabbtn" data-set="dados">DADOS</button>
        </div>

        <div class="set-section show" id="set-voz">
          <label>Voz do sistema</label>
          <select id="voiceSelect"></select>
          <div class="range-row"><label>Velocidade</label><input type="range" id="voiceRate" min="0.5" max="1.3" step="0.05" value="${config.voice.rate}"><span class="val" id="voiceRateVal">${config.voice.rate.toFixed(2)}</span></div>
          <div class="range-row"><label>Tom (pitch)</label><input type="range" id="voicePitch" min="0.3" max="1.2" step="0.05" value="${config.voice.pitch}"><span class="val" id="voicePitchVal">${config.voice.pitch.toFixed(2)}</span></div>
          <div class="voice-test-row">
            <button id="voiceTestBtn">▶ TESTAR VOZ</button>
            <button id="voiceSaveBtn">SALVAR VOZ</button>
          </div>
          <div class="toggle-row">
            <span>EFEITOS SONOROS</span>
            <label class="switch"><input type="checkbox" id="soundToggle" ${config.soundEnabled ? 'checked' : ''}><span class="slider-tog"></span></label>
          </div>
          <p class="set-hint">Perfil A.P.O.L.L.O.: voz masculina grave (pitch ~0.6) e cadência calma (~0.92). Escolha um Tom masculino disponível no seu navegador pra um efeito mais próximo do reator.</p>
        </div>

        <div class="set-section" id="set-agenda">
          <p class="set-hint"><b>Como pegar o link:</b> Google Agenda no computador → ⚙ Configurações → clique na agenda na lista à esquerda → "Integrar agenda" → copie o "Endereço secreto em formato iCal". Esse link fica salvo só no seu navegador e nunca é enviado à IA.</p>
          <div id="calendarRows"></div>
          <button class="set-add" id="addCalendarRow">+ ADICIONAR AGENDA</button>
        </div>

        <div class="set-section" id="set-calendario">
          <label>Nome do usuário (saudação)</label>
          <input type="text" id="calUserName" placeholder="Senhor" value="${config.calUserName}">
          <div class="row-grid">
            <input type="text" id="calState" placeholder="Estado (UF) — ex: SP" maxlength="2" style="text-transform:uppercase;" value="${config.calState}">
            <input type="text" id="calCity" placeholder="Município — ex: Jundiaí" value="${config.calCity}">
          </div>
          <p class="set-hint">Feriados nacionais (fixos e móveis) são calculados automaticamente para qualquer ano. Feriados estaduais são aplicados pela UF acima. Use os campos abaixo para feriados municipais ou personalizados.</p>
          <label>Feriados personalizados (municipais/estaduais)</label>
          <div id="calCustomHolidayRows"></div>
          <button class="set-add" id="addCustomHolidayRow">+ ADICIONAR FERIADO</button>
          <div class="toggle-row">
            <span>NOTIFICAÇÃO SONORA NOS LEMBRETES</span>
            <label class="switch"><input type="checkbox" id="calSoundToggle" ${config.calSoundEnabled ? 'checked' : ''}><span class="slider-tog"></span></label>
          </div>
          <div class="toggle-row">
            <span>AVISO POR VOZ NOS LEMBRETES</span>
            <label class="switch"><input type="checkbox" id="calVoiceToggle" ${config.calVoiceEnabled ? 'checked' : ''}><span class="slider-tog"></span></label>
          </div>
          <button class="set-add" id="saveCalSettingsBtn">SALVAR CALENDÁRIO</button>
        </div>

        <div class="set-section" id="set-emails">
          <p class="set-hint">
            <b>Ordem importa:</b> (1) ative a verificação em 2 etapas em myaccount.google.com/security &nbsp;
            (2) depois vá em myaccount.google.com/apppasswords, crie um app "Apollo" e copie a senha de 16 letras &nbsp;
            (3) cole essa senha aqui — NÃO é sua senha normal do Gmail. O A.P.O.L.L.O. só LÊ e-mails (BODY.PEEK): nunca marca como lido, responde ou apaga nada. Remetente/assunto/trecho são enviados à Anthropic só pra triagem.
          </p>
          <div id="emailRows"></div>
          <button class="set-add" id="addEmailRow">+ ADICIONAR CONTA</button>
        </div>

        <div class="set-section" id="set-noticias">
          <label>Assuntos (separados por vírgula)</label>
          <input type="text" id="newsSubjects" placeholder="jundiaí, futebol, IA, tecnologia" value="${config.news.subjects.join(', ')}">
          <div class="range-row"><label>Manchetes</label><input type="range" id="newsCount" min="3" max="10" step="1" value="${config.news.count}"><span class="val" id="newsCountVal">${config.news.count}</span></div>
          <p class="set-hint">Região: Brasil · Idioma: português · Atualiza a cada 30 min (fonte gratuita: Google News RSS).</p>
          <button class="set-add" id="saveNewsBtn">SALVAR NOTÍCIAS</button>
        </div>

        <div class="set-section" id="set-motor">
          <label>Nível de cérebro</label>
          <div class="model-opt ${config.model === 'claude-haiku-4-5' ? 'active' : ''}" data-model="claude-haiku-4-5"><input type="radio" name="modelLevel" ${config.model === 'claude-haiku-4-5' ? 'checked' : ''}><div><div class="m-name">ECONÔMICO</div><div class="m-desc">claude-haiku-4-5 · rápido e barato</div></div></div>
          <div class="model-opt ${config.model === 'claude-sonnet-5' ? 'active' : ''}" data-model="claude-sonnet-5"><input type="radio" name="modelLevel" ${config.model === 'claude-sonnet-5' ? 'checked' : ''}><div><div class="m-name">EQUILIBRADO</div><div class="m-desc">claude-sonnet-5 · meio-termo ideal</div></div></div>
          <div class="model-opt ${config.model === 'claude-opus-4-8' ? 'active' : ''}" data-model="claude-opus-4-8"><input type="radio" name="modelLevel" ${config.model === 'claude-opus-4-8' ? 'checked' : ''}><div><div class="m-name">MÁXIMO</div><div class="m-desc">claude-opus-4-8 · o mais inteligente</div></div></div>
          <div class="toggle-row">
            <span>MODO ECONOMIA</span>
            <label class="switch"><input type="checkbox" id="economyToggle" ${config.economyMode ? 'checked' : ''}><span class="slider-tog"></span></label>
          </div>
          <p class="set-hint">Com o modo economia ligado: agenda e notícias não gastam token, e-mails são triados em 1 chamada por lote com cache, comandos comuns são respondidos sem chamar a API, e o digest usa 1 chamada compacta por dia.</p>
        </div>

        <div class="set-section" id="set-automacao">
          <p class="set-hint"><b>Regras simples:</b> "se chegar essa hora, o A.P.O.L.L.O. fala isso." Funciona enquanto a aba estiver aberta.</p>
          <div class="toggle-row">
            <span>NOTIFICAÇÕES DO SISTEMA</span>
            <label class="switch"><input type="checkbox" id="notifToggle"><span class="slider-tog"></span></label>
          </div>
          <div id="ruleRows"></div>
          <button class="set-add" id="addRuleRow">+ ADICIONAR REGRA</button>
        </div>

        <div class="set-section" id="set-telegram">
          <p class="set-hint">
            <b>Como criar seu bot (grátis):</b> abra o Telegram → procure <b>@BotFather</b> → envie <b>/newbot</b> →
            escolha um nome e um @usuário → ele te dá um TOKEN. Cole o token abaixo, mande UMA mensagem qualquer pro
            seu bot, e clique em "detectar conversa" pra eu pegar o chat ID automaticamente.
          </p>
          <label>Token do bot</label>
          <input id="tgToken" type="password" placeholder="123456:ABC-DEF..." value="${config.telegram.token}">
          <label>Chat ID</label>
          <div style="display:flex; gap:6px;">
            <input id="tgChatId" type="text" placeholder="detectado automaticamente" style="flex:1;" value="${config.telegram.chatId}">
            <button class="rm-row" id="tgDetectBtn" style="border-color:var(--theme); color:var(--theme); padding:0 10px;">detectar</button>
          </div>
          <div class="toggle-row">
            <span>TELEGRAM ATIVO</span>
            <label class="switch"><input type="checkbox" id="tgEnabledToggle" ${config.telegram.enabled ? 'checked' : ''}><span class="slider-tog"></span></label>
          </div>
          <button class="set-add" id="tgSaveBtn">SALVAR TELEGRAM</button>
          <p class="set-hint" id="tgStatusHint"></p>
        </div>

        <div class="set-section" id="set-dados">
          <p class="set-hint"><b>Backup completo:</b> exporte todas as notas, tarefas, finanças, estudos, configurações e até a chave de API num único arquivo JSON. Você pode restaurar em qualquer navegador (Borda/Chrome) com o botão importar.</p>
          <button class="set-add" id="exportDataBtn" style="border-style:solid;">⬇ EXPORTAR BACKUP</button>
          <button class="set-add" id="importDataBtn" style="border-style:solid; margin-top:8px;">⬆ IMPORTAR BACKUP</button>
          <input type="file" id="importFileInput" accept="application/json" style="display:none;">
        </div>

        <div class="modal-actions">
          <button class="btn-cancel" id="settingsClose">Fechar</button>
        </div>
      </div>
    `;
  }

  private bindEvents() {
    if (!this.element) return;

    // Tab switching
    this.element.querySelectorAll('.set-tabbtn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.element?.querySelectorAll('.set-tabbtn').forEach(b => b.classList.remove('active'));
        this.element?.querySelectorAll('.set-section').forEach(s => s.classList.remove('show'));
        btn.classList.add('active');
        const section = this.element?.querySelector(`#set-${btn.getAttribute('data-set')}`);
        section?.classList.add('show');
      });
    });

    // Close
    this.element.querySelector('#settingsClose')?.addEventListener('click', () => {
      document.getElementById('settingsOverlay')?.classList.remove('show');
    });

    // Voice test/save
    this.element.querySelector('#voiceTestBtn')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:voiceTest'));
    });
    this.element.querySelector('#voiceSaveBtn')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:voiceSave'));
    });

    // Range inputs
    this.element.querySelector('#voiceRate')?.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      this.element!.querySelector('#voiceRateVal')!.textContent = parseFloat(val).toFixed(2);
    });
    this.element.querySelector('#voicePitch')?.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      this.element!.querySelector('#voicePitchVal')!.textContent = parseFloat(val).toFixed(2);
    });
    this.element.querySelector('#newsCount')?.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      this.element!.querySelector('#newsCountVal')!.textContent = val;
    });

    // Model selection
    this.element.querySelectorAll('.model-opt').forEach(opt => {
      opt.addEventListener('click', () => {
        this.element?.querySelectorAll('.model-opt').forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        const radio = opt.querySelector('input[type=radio]') as HTMLInputElement;
        if (radio) radio.checked = true;
      });
    });

    // Toggles
    const toggleIds = ['soundToggle', 'calSoundToggle', 'calVoiceToggle', 'economyToggle', 'notifToggle', 'tgEnabledToggle'];
    toggleIds.forEach(id => {
      this.element?.querySelector(`#${id}`)?.addEventListener('change', (e) => {
        window.dispatchEvent(new CustomEvent('apollo:configChange', { detail: { key: id, value: (e.target as HTMLInputElement).checked } }));
      });
    });

    // Export/Import
    this.element.querySelector('#exportDataBtn')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('apollo:exportData'));
    });
    this.element.querySelector('#importDataBtn')?.addEventListener('click', () => {
      const input = this.element?.querySelector('#importFileInput') as HTMLInputElement;
      input?.click();
    });
    this.element.querySelector('#importFileInput')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          window.dispatchEvent(new CustomEvent('apollo:importData', { detail: { data: reader.result as string } }));
        };
        reader.readAsText(file);
      }
    });
  }

  destroy() {}
}