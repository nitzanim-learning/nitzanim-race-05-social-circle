const labels = ['כספת ניצנים', 'קליק קבוצתי', 'מכבש המניפסטים', 'קיר הקולות', 'מעגל האמון והקול', 'מעבדת Python'];
const completionKey = id => `nitzanim_v1_station${id}_complete`;
const current = '05';
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const map = document.querySelector('.race-map');
const steps = [...map.querySelectorAll('[data-station-step]')];
let selected = current;
let locallyCompleted = false;
let stamped = false;
let soundOn = false;
let audio;
let toastTimer;
let paint;

export function renderRace() {
  let unavailable = false;
  let count = 0;
  steps.forEach((button, i) => {
    const id = button.dataset.stationStep;
    let completed = id === current && locallyCompleted;
    try {
      const value = localStorage.getItem(completionKey(id));
      completed ||= value === 'true' || value === '1';
    } catch { unavailable = true; }
    if (completed) count++;
    const status = `${completed ? 'הושלמה' : id === current ? 'אתן כאן' : unavailable ? 'מצב לא זמין' : 'טרם הושלמה'}${completed && id === current ? ' · אתן כאן' : ''}`;
    const name = `תחנה ${id} · ${labels[i]} · ${status}`;
    button.toggleAttribute('data-complete', completed);
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', String(id === selected));
    if (id === selected && $('race-detail').textContent !== name) $('race-detail').textContent = name;
  });
  $('race-total').textContent = unavailable ? '6 תחנות' : `${count} מתוך 6 הושלמו`;
  $('race-loading').hidden = true;
  $('race-content').removeAttribute('aria-busy');
  $('race-empty').hidden = count > 0 || unavailable;
  $('race-error').hidden = !unavailable;
  map.toggleAttribute('data-on-route', count > 0);
}

export function markStationComplete(onStorageFailure) {
  const node = steps.find(step => step.dataset.stationStep === current);
  if (!stamped && !node.hasAttribute('data-complete') && !reduced.matches) {
    stamped = true;
    node.animate([{transform:'scale(1.6) rotate(-14deg)',opacity:.6},{transform:'scale(1) rotate(0deg)',opacity:1}],{duration:430,easing:'cubic-bezier(.15,.85,.3,1.2)'});
  }
  locallyCompleted = true;
  try { localStorage.setItem(completionKey(current), 'true'); }
  catch { onStorageFailure(); }
  renderRace();
}

export function toast(message) {
  const box = $('station-toast');
  clearTimeout(toastTimer);
  box.textContent = message;
  toastTimer = setTimeout(() => { box.textContent = ''; }, 3100);
}

function setSound(enabled) {
  soundOn = enabled;
  $('sound').setAttribute('aria-pressed', String(enabled));
  $('sound').querySelector('[data-sound-state]').textContent = enabled ? 'פעילים' : 'כבויים';
}

export function cue(kind = 'tap') {
  if (reduced.matches || !soundOn || audio?.state !== 'running') return;
  const notes = kind === 'success' ? [392, 523.25, 659.25, 783.99] : [554.37];
  notes.forEach((frequency, index) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime + index * .075;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, start);
    gain.gain.exponentialRampToValueAtTime(.04, start + .018);
    gain.gain.exponentialRampToValueAtTime(.001, start + .14);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .15);
    oscillator.addEventListener('ended', () => { oscillator.disconnect(); gain.disconnect(); }, {once:true});
  });
}

export function transition(update) {
  if (reduced.matches) { update(); return; }
  if (typeof document.startViewTransition === 'function') {
    const movement = document.startViewTransition(update);
    // A tab switch or another quick selection can skip the animation.
    movement.ready.catch(() => {});
    return;
  }
  update();
  const activity = $('activity');
  activity.classList.remove('is-entering');
  requestAnimationFrame(() => activity.classList.add('is-entering'));
}

export function celebrate() {
  if (reduced.matches || document.hidden) return;
  const canvas = $('station-spark');
  const context = canvas.getContext('2d');
  if (!context) return;
  cancelAnimationFrame(paint);
  const scale = Math.min(devicePixelRatio || 1, 2);
  const {innerWidth: width, innerHeight: height} = window;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.scale(scale, scale);
  const marks = Array.from({length:26}, (_, i) => ({
    x: width * .5, y: height * .42, vx: (Math.random() - .5) * 270, vy: -65 - Math.random() * 160,
    size: Math.random() * 5 + 3, color: ['#953e2c','#176458','#9b641f'][i % 3]
  }));
  const start = performance.now();
  canvas.hidden = false;
  const frame = now => {
    const t = (now - start) / 1000;
    context.clearRect(0, 0, width, height);
    if (t >= .65 || reduced.matches || document.hidden) { canvas.hidden = true; return; }
    context.globalAlpha = 1 - t / .65;
    for (const mark of marks) {
      context.fillStyle = mark.color;
      context.fillRect(mark.x + mark.vx * t, mark.y + mark.vy * t + 220 * t * t, mark.size, mark.size);
    }
    paint = requestAnimationFrame(frame);
  };
  paint = requestAnimationFrame(frame);
}

export function setupV4() {
  $('race-loading').hidden = false;
  $('race-content').setAttribute('aria-busy', 'true');
  requestAnimationFrame(renderRace);
  steps.forEach(button => button.addEventListener('click', () => { selected = button.dataset.stationStep; renderRace(); cue(); }));
  window.addEventListener('storage', event => {
    if (event.key === null || /^nitzanim_v1_station0[1-6]_complete$/.test(event.key)) renderRace();
  });
  window.addEventListener('pageshow', renderRace);
  const discussion = $('discussion-dialog');
  $('discussion-copy').textContent = $('discussion-question').textContent;
  $('open-discussion').hidden = false;
  $('open-discussion').addEventListener('click', () => discussion.showModal());
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const sound = $('sound');
  const motionSound = () => {
    sound.hidden = reduced.matches;
    if (reduced.matches) { setSound(false); audio?.suspend().catch(() => {}); }
  };
  motionSound(); reduced.addEventListener('change', motionSound);
  sound.addEventListener('click', async () => {
    if (soundOn) { setSound(false); if (audio?.state === 'running') await audio.suspend().catch(() => {}); return; }
    try {
      audio ??= new Audio();
      await audio.resume();
      setSound(audio.state === 'running');
      if (soundOn) cue();
      else toast('לא הצלחנו להפעיל צלילים. אפשר להמשיך בלי צלילים.');
    } catch { setSound(false); toast('לא הצלחנו להפעיל צלילים. אפשר להמשיך בלי צלילים.'); }
  });
}
