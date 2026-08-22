import { AREAS } from '@shared/types';

import { brainStore } from '../stores';

export class Legend {
  private element: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.subscribe();
  }

  private subscribe() {
    this.unsubscribes.push(brainStore.subscribe(() => this.render()));
  }

  private render() {
    if (!this.element) return;
    const { notes } = brainStore.getState();
    
    const areaCounts: Record<string, number> = {};
    notes.forEach(n => { areaCounts[n.area] = (areaCounts[n.area] || 0) + 1; });

    this.element.innerHTML = `
      <div class="legend">
        ${Object.entries(AREAS).filter(([key]) => areaCounts[key] > 0).map(([key, config]) => `
          <div class="item">
            <span class="dot" style="background:${config.color}"></span>
            <span>${config.label} (${areaCounts[key]})</span>
          </div>
        `).join('')}
        <span class="injected mono" id="injectedCount">0 injetadas hoje</span>
      </div>
    `;
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}