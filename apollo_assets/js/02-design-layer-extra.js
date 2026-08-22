/* ══════════════════════════════════════════════════════════════════
   DESIGN LAYER EXTRA — modo apresentação (alto contraste)
   ══════════════════════════════════════════════════════════════════ */
(function(){
  const style = document.createElement("style");
  style.textContent = `
    body.dl-highcontrast{ filter: contrast(1.12) saturate(1.25); }
    body.dl-highcontrast .panel, body.dl-highcontrast .modal{ box-shadow: 0 0 0 1px rgba(82,207,255,.35) !important; }
    #presentBtn.active{ background: var(--dl-grad, linear-gradient(120deg,#52cfff,#c2e9ff)) !important; color:#031018 !important; }
  `;
  document.head.appendChild(style);
})();
