import { AREAS } from '@shared/types';

import { brainStore, configStore } from '../stores';

export class Graph {
  private element: HTMLElement | null = null;
  private unsubscribes: Array<() => void> = [];
  private flashNodeId: string | null = null;

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.subscribe();
  }

  private subscribe() {
    this.unsubscribes.push(brainStore.subscribe((state) => {
      this.flashNodeId = state.flashNodeId;
      this.render();
    }));
  }

  private render() {
    if (!this.element) return;
    const { notes, relations } = brainStore.getState();
    
    if (notes.length === 0) {
      this.element.innerHTML = `
        <svg viewBox="0 0 1000 540" preserveAspectRatio="xMidYMid meet">
          <text x="500" y="270" text-anchor="middle" fill="var(--dl-txt3)" font-family="var(--dl-font-mono)" font-size="14">
            SECOND BRAIN VAZIO — converse com A.P.O.L.L.O. para criar notas
          </text>
        </svg>
      `;
      return;
    }

    const validIds = new Set(notes.map(n => n.id));
    const rels = relations.filter(r => validIds.has(r.source) && validIds.has(r.target));
    const W = 1000, H = 540, cx = W / 2, cy = H / 2;
    const n = notes.length || 1;
    const rx = Math.min(400, 210 + n * 8);
    const ry = Math.min(220, 150 + n * 4);

    const pos: Record<string, { x: number; y: number }> = {};
    notes.forEach((note, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      pos[note.id] = { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });

    const connectionCount = (id: string) => rels.filter(r => r.source === id || r.target === id).length;

    let svg = `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;display:block;">
        <defs>
          <radialGradient id="coreGrad" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#f1fbff"/>
            <stop offset="45%" stop-color="#c2e9ff"/>
            <stop offset="100%" stop-color="#52cfff"/>
          </defns>
          <linearGradient id="edgeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#c2e9ff"/>
            <stop offset="100%" stop-color="#2dd4ff"/>
          </linearGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
    `;

    // Edges
    rels.forEach(rel => {
      const source = rel.source, target = rel.target;
      const a = pos[source], b = pos[target];
      if (!a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const ux = dx / dist, uy = dy / dist;
      const r = 22;
      const x1 = a.x + ux * r, y1 = a.y + uy * r;
      const x2 = b.x - ux * r, y2 = b.y - uy * r;
      svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="url(#edgeGrad)" stroke-width="1.5" opacity="0.6"/>`;
    });

    // Nodes
    notes.forEach(note => {
      const p = pos[note.id];
      if (!p) return;
      const area = AREAS[note.area as keyof typeof AREAS] || AREAS.meta;
      const connections = connectionCount(note.id);
      const r = Math.max(18, Math.min(38, 18 + connections * 3));
      const flashing = note.id === this.flashNodeId;
      
      svg += `
        <g transform="translate(${p.x}, ${p.y})" style="cursor:pointer;" data-id="${note.id}">
          <circle r="${r + 4}" fill="transparent" stroke="${area.color}" stroke-width="1.5" opacity="${flashing ? '1' : '0.3'}" ${flashing ? 'style="animation:pulse 1s ease-in-out infinite"' : ''}/>
          <circle r="${r}" fill="url(#coreGrad)" stroke="${area.color}" stroke-width="2" filter="url(#glow)"/>
          <text x="0" y="${r + 14}" text-anchor="middle" fill="var(--dl-txt2)" font-family="var(--dl-font-mono)" font-size="9">${this.escapeHtml(note.title)}</text>
        </g>
      `;
    });

    svg += `
        <style>
          @keyframes pulse { 0%,100%{opacity:.3;} 50%{opacity:1;} }
        </style>
      </svg>
    `;

    this.element.innerHTML = svg;

    // Click handlers
    this.element.querySelectorAll('[data-id]').forEach(g => {
      g.addEventListener('click', () => {
        const id = g.getAttribute('data-id');
        if (id) window.dispatchEvent(new CustomEvent('apollo:selectNode', { detail: { id } }));
      });
    });
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  destroy() {
    this.unsubscribes.forEach(unsub => unsub());
  }
}