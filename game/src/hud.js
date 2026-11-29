// Bengkel Gravitasi — the DOM interface: toolbar, challenge panel, score,
// toasts, title and end screens. The 3D canvas never draws UI text, so the
// screenshots stay readable at a glance.
import { PARTS, PART_ORDER, CHALLENGES, CHALLENGE_ORDER } from './config.js';

export class Hud {
  constructor(game) {
    this.game = game;
    this.el = {};
    for (const id of ['topbar', 'score', 'blocks', 'fps', 'gravity', 'muteBtn', 'challengeCard', 'challengeName', 'challengeBlurb', 'challengeProgress', 'toolbar', 'toast', 'titleScreen', 'endScreen', 'endTitle', 'endText', 'endScore', 'helpScreen']) {
      this.el[id] = document.getElementById(id);
    }
    this.buildToolbar();
    this.buildModeButtons();
    this.el.muteBtn.addEventListener('click', () => this.game.toggleMute());
    this.toastTimer = null;
  }

  buildToolbar() {
    const bar = this.el.toolbar;
    bar.innerHTML = '';
    for (const id of PART_ORDER) {
      const part = PARTS[id];
      const btn = document.createElement('button');
      btn.className = 'tool-btn part-btn';
      btn.dataset.part = id;
      btn.innerHTML = `<span class="key">${part.key}</span><span class="label">${part.name}</span>`;
      btn.addEventListener('click', () => this.game.controls.setPart(id));
      bar.appendChild(btn);
    }
    const tools = [
      { id: 'cannon', label: 'Meriam', key: 'C' },
      { id: 'move', label: 'Pindah', key: 'V' },
      { id: 'delete', label: 'Hapus', key: 'X' },
    ];
    for (const t of tools) {
      const btn = document.createElement('button');
      btn.className = 'tool-btn';
      btn.dataset.tool = t.id;
      btn.innerHTML = `<span class="key">${t.key}</span><span class="label">${t.label}</span>`;
      btn.addEventListener('click', () => this.game.controls.setTool(t.id));
      bar.appendChild(btn);
    }
    const fire = document.createElement('button');
    fire.className = 'tool-btn fire-btn';
    fire.innerHTML = '<span class="key">Spasi</span><span class="label">TEMBAK</span>';
    fire.addEventListener('click', () => this.game.fireCannon());
    bar.appendChild(fire);
    // Power slider.
    const power = document.createElement('div');
    power.className = 'slider-box';
    power.innerHTML = `<label>Kekuatan <span id="powerVal">22</span></label><input id="powerSlider" type="range" min="10" max="34" value="22">`;
    bar.appendChild(power);
    power.querySelector('#powerSlider').addEventListener('input', (e) => {
      this.game.controls.power = Number(e.target.value);
      power.querySelector('#powerVal').textContent = e.target.value;
      this.game.updateTrajectory();
    });
    const grav = document.createElement('div');
    grav.className = 'slider-box';
    grav.innerHTML = `<label>Gravitasi <span id="gravVal">-13.5</span></label><input id="gravSlider" type="range" min="-30" max="0" step="0.5" value="-13.5">`;
    bar.appendChild(grav);
    grav.querySelector('#gravSlider').addEventListener('input', (e) => {
      this.game.setGravity(Number(e.target.value));
      grav.querySelector('#gravVal').textContent = e.target.value;
    });
    const slow = document.createElement('button');
    slow.className = 'tool-btn';
    slow.innerHTML = '<span class="key">T</span><span class="label">Lambat</span>';
    slow.addEventListener('click', () => this.game.toggleSlowMo());
    bar.appendChild(slow);
    const reset = document.createElement('button');
    reset.className = 'tool-btn';
    reset.innerHTML = '<span class="key">R</span><span class="label">Ulangi</span>';
    reset.addEventListener('click', () => this.game.resetMode());
    bar.appendChild(reset);
  }

  buildModeButtons() {
    const wrap = document.getElementById('modeButtons');
    wrap.innerHTML = '';
    for (const id of CHALLENGE_ORDER) {
      const c = CHALLENGES[id];
      const btn = document.createElement('button');
      btn.className = 'mode-btn';
      btn.innerHTML = `<strong>${c.name}</strong><span>${c.blurb}</span>`;
      btn.addEventListener('click', () => this.game.startMode(id));
      wrap.appendChild(btn);
    }
  }

  setActivePart(partId) {
    for (const btn of this.el.toolbar.querySelectorAll('.part-btn')) {
      btn.classList.toggle('active', btn.dataset.part === partId);
    }
  }

  setActiveTool(tool) {
    const selectedPart = this.game.controls ? this.game.controls.selectedPart : null;
    for (const btn of this.el.toolbar.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    }
    for (const btn of this.el.toolbar.querySelectorAll('.part-btn')) {
      btn.classList.toggle('active', tool === 'place' && btn.dataset.part === selectedPart);
    }
  }

  setScore(score) {
    this.el.score.textContent = `Skor ${score}`;
  }

  setBlocks(n) {
    this.el.blocks.textContent = `${n} bagian`;
  }

  setFps(fps) {
    this.el.fps.textContent = `${fps} fps`;
  }

  setGravityLabel(g) {
    this.el.gravity.textContent = g === 0 ? 'Gravitasi: 0 (melayang)' : `Gravitasi: ${g}`;
    const slider = document.getElementById('gravSlider');
    if (slider) slider.value = String(g);
    const val = document.getElementById('gravVal');
    if (val) val.textContent = String(g);
  }

  setMuted(muted) {
    this.el.muteBtn.textContent = muted ? 'Suara: Mati' : 'Suara: Hidup';
  }

  setChallenge(challenge) {
    this.el.challengeName.textContent = challenge.name;
    this.el.challengeBlurb.textContent = challenge.blurb;
    this.el.challengeProgress.textContent = '';
  }

  setProgress(text) {
    this.el.challengeProgress.textContent = text;
  }

  toast(text, ms = 2600) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), ms);
  }

  showTitle() {
    this.el.titleScreen.classList.add('show');
    this.el.endScreen.classList.remove('show');
  }

  hideTitle() {
    this.el.titleScreen.classList.remove('show');
  }

  showEnd(title, text, score) {
    this.el.endTitle.textContent = title;
    this.el.endText.textContent = text;
    this.el.endScore.textContent = `Skor akhir: ${score}`;
    this.el.endScreen.classList.add('show');
  }

  hideEnd() {
    this.el.endScreen.classList.remove('show');
  }

  showHelp() {
    this.el.helpScreen.classList.add('show');
  }

  hideHelp() {
    this.el.helpScreen.classList.remove('show');
  }

  toggleHelp() {
    this.el.helpScreen.classList.toggle('show');
  }

  hideOverlays() {
    this.hideHelp();
    this.hideEnd();
  }
}
