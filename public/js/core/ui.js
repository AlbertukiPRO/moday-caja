/* ========================================================================
   UTILIDADES VISUALES Y SONORAS
   ======================================================================== */
const UI = {
  money(n) {
    return '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  beep(freq = 1040) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {}
  },

  toast(text) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast-pill';
    el.innerHTML = `<i class="ph-fill ph-check-circle" style="color:#6EE7B7; font-size:1.15rem;"></i> <span>${text}</span>`;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  },

  thumb(img) {
    const val = String(img || '').trim();
    if (!val) return '📦';
    if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image')) {
      return `<img src="${val}" alt="prod" loading="lazy" onerror="this.parentElement.textContent='📦'" />`;
    }
    return val;
  },

  badgeHtml(tag) {
    if (tag === 'Best Seller') return `<span class="shoppy-badge badge-bestseller"><i class="ph-fill ph-fire"></i> Best Seller</span>`;
    if (tag === 'Caduca Pronto') return `<span class="shoppy-badge badge-expiring"><i class="ph-fill ph-clock-countdown"></i> Caduca Pronto</span>`;
    if (tag === 'Nuevo') return `<span class="shoppy-badge badge-mint"><i class="ph-fill ph-sparkle"></i> Nuevo</span>`;
    return `<span class="shoppy-badge badge-category">${tag}</span>`;
  }
};