export class FaceMode {
  private static instance: FaceMode | null = null;
  private element: HTMLElement | null = null;
  private isOpen = false;

  static getInstance(): FaceMode {
    if (!FaceMode.instance) FaceMode.instance = new FaceMode();
    return FaceMode.instance;
  }

  static toggle() {
    FaceMode.getInstance().toggle();
  }

  static open() {
    FaceMode.getInstance().open();
  }

  static close() {
    FaceMode.getInstance().close();
  }

  private constructor() {}

  mount(container: HTMLElement) {
    this.element = container;
    this.render();
    this.bindEvents();
  }

  private render() {
    if (!this.element) return;
    
    this.element.innerHTML = `
      <div id="faceOverlay" class="face-overlay" style="display:none;">
        <div class="face-container">
          <div class="face-header">
            <h2 class="face-title mono">FACE MODE</h2>
            <button class="face-close" id="faceClose">×</button>
          </div>
          <div class="face-content">
            <canvas id="faceCanvas"></canvas>
          </div>
        </div>
      </div>
    `;

    this.bindFaceEvents();
  }

  private bindFaceEvents() {
    const closeBtn = this.element?.querySelector('#faceClose');
    const overlay = this.element?.querySelector('#faceOverlay');
    
    closeBtn?.addEventListener('click', () => this.close());
    overlay?.addEventListener('click', (e) => { if (e.target === overlay) this.close(); });
  }

  private bindEvents() {
    const faceBtn = document.getElementById('faceBtn');
    faceBtn?.addEventListener('click', () => this.toggle());
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    const overlay = this.element?.querySelector('#faceOverlay') as HTMLElement;
    if (overlay) {
      overlay.style.display = 'flex';
      this.isOpen = true;
      this.initFaceCanvas();
    }
  }

  close() {
    const overlay = this.element?.querySelector('#faceOverlay') as HTMLElement;
    if (overlay) {
      overlay.style.display = 'none';
      this.isOpen = false;
    }
  }

  private initFaceCanvas() {
    const canvas = this.element?.querySelector('#faceCanvas') as HTMLCanvasElement;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Simple animated face
    let time = 0;
    const animate = () => {
      if (!this.isOpen) return;
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const radius = Math.min(canvas.width, canvas.height) * 0.35;
      
      time += 0.02;
      
      // Face circle
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#52cfff';
      ctx.lineWidth = 2;
      ctx.stroke();
      
      // Eyes
      const eyeY = centerY - radius * 0.3;
      const eyeOffset = radius * 0.35;
      const eyeRadius = radius * 0.08;
      
      // Left eye
      const leftEyeX = centerX - eyeOffset + Math.sin(time) * 3;
      const leftEyeY = eyeY + Math.cos(time * 0.7) * 2;
      ctx.beginPath();
      ctx.arc(leftEyeX, leftEyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#52cfff';
      ctx.fill();
      
      // Right eye
      const rightEyeX = centerX + eyeOffset + Math.sin(time) * 3;
      const rightEyeY = eyeY + Math.cos(time * 0.7) * 2;
      ctx.beginPath();
      ctx.arc(rightEyeX, rightEyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      
      // Mouth (reacts to speaking)
      const mouthY = centerY + radius * 0.3;
      const mouthWidth = radius * 0.6;
      ctx.beginPath();
      ctx.moveTo(centerX - mouthWidth / 2, mouthY);
      ctx.quadraticCurveTo(
        centerX, 
        mouthY + Math.sin(time * 5) * 10, 
        centerX + mouthWidth / 2, 
        mouthY
      );
      ctx.strokeStyle = '#52cfff';
      ctx.lineWidth = 3;
      ctx.stroke();
      
      requestAnimationFrame(animate);
    };
    animate();
  }

  destroy() {}
}