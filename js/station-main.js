import { GATE_MS, DURATIONS, startTimer, elapsed, checkpoint, clockText } from './timer.js';
import { KEY_PREFIX, readyForPass, bindGatekeeper, showPass } from './gatekeeper.js';
import { setupV4, markStationComplete, cue, toast, celebrate, transition } from './v5-base.js';
import { noMotion, setupWheel, setupExtras, feedbackPulse } from './v5-extras.js';
import { setupProgress, reportProgress } from './v5-progress.js';

const $ = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-mode]')];
const checks = [...document.querySelectorAll('[data-check]')];
const roles = [...document.querySelectorAll('.role-grid details')];
const diagram = $('diagram');
const hasRounds = Boolean($('round-label'));
const shapes = ['circle','triangle','square','diamond','bar','arch'];
const cardFields = ['title','prompt','tag','twist'];
const snapshotCard = card => card && cardFields.every(key => typeof card[key] === 'string' && card[key].trim() && card[key].length <= 600)
  ? Object.fromEntries(cardFields.map(key => [key,card[key]])) : null;
const pressureCards = [
  'נשארה רק דקה להחליט. איזה חלק בתוכנית אפשר לעשות מיד?',
  'חצי מהציוד לא זמין. מה אפשר לעשות עם מה שנשאר?',
  'דמות חדשה מצטרפת ורוצה לעזור. איך תתנו גם לה תפקיד?',
  'דמות אחת לא שמעה את ההסבר. איך תעדכנו אותה בלי להתחיל מחדש?',
  'הצעה אחת לא נוחה לאחת הדמויות. מה תשנו כדי שתוכל להשתתף?',
  'הצוות צריך להסביר את הבחירה במשפט אחד. מהו הצעד הכי חשוב?'
];
const ROTATE_MS = 30_000;
const teamPattern = /^[A-Z0-9]{3,12}$/;
const validTeam = team => typeof team === 'string' && teamPattern.test(team);
function storageFailure() {
  if ($('storage-status')?.hidden) {
    $('storage-status').hidden = false;
  }
}
const read = key => { try { return localStorage.getItem(KEY_PREFIX + key); } catch { storageFailure(); return null; } };
let demo = false;
let demoSnapshot;
const write = (key, value) => { if (demo) return; try { localStorage.setItem(KEY_PREFIX + key, value); } catch { storageFailure(); } };
const newId = () => {
  let id;
  do { id = Array.from({length:6}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); } while (read(`team_${id}`));
  return id;
};
const initial = () => ({ mode:null, timer:null, checks:[false,false,false], pass:null, roles:[false,false,false], layout:null, deck:[], card:null, cardSnapshot:null, round:1, pressure:[], builder:Array(6).fill('') });
const requestedId = new URLSearchParams(location.search).get('teamId')?.toUpperCase();
const previousId = read('active_team');
let team = validTeam(requestedId) ? requestedId : validTeam(previousId) ? previousId : newId();
let state = readTeam(team);
let view = null;
const peerEnabled = Boolean($('peer-discovery'));
const peerPrompts = Object.freeze([
  'מצאו מישהי בצוות שפתרה חידת היגיון. מה עזר לה להתקדם?',
  'גלו תחביב משותף מחוץ לטכנולוגיה. מה כל אחת אוהבת בו?',
  'מי למדה פעם משהו שנראה קשה בהתחלה? שתפו דרך אחת שעזרה לכן ללמוד.',
  'גלו כישרון שימושי שלא הייתן מנחשות שיש למישהי בצוות.',
  'גלו דבר אחד שכל אחת אוהבת לעשות בדרך שונה. מה אפשר ללמוד מהדרכים השונות?',
  'מצאו מישהי שהפכה טעות לרעיון. מה היא שינתה בעקבות הטעות?',
  'גלו דרך אחת שבה מישהי בצוות אוהבת לעזור לאחרות ללמוד.',
  'אם הייתן בונות משהו ביחד, איזו יכולת לא צפויה כל אחת הייתה מביאה לפרויקט?'
]);
const insightInputs = [...document.querySelectorAll('[data-insight-input]')];
const insightToggles = [...document.querySelectorAll('[data-insight-toggle]')];
const insightLimit = 140;
const validPeerIndex = n => Number.isInteger(n) && n >= 0 && n < peerPrompts.length;
const defaultPeer = () => ({ remaining: [], card: null, insights: ['', '', ''], open: [false, false, false] });
function readPeer(id) {
  try {
    const saved = JSON.parse(read(`peer_${id}`));
    if (!saved || typeof saved !== 'object') return defaultPeer();
    const card = validPeerIndex(saved.card) ? saved.card : null;
    return {
      card,
      remaining: Array.isArray(saved.remaining) ? [...new Set(saved.remaining.filter(n => validPeerIndex(n) && n !== card))] : [],
      insights: Array.from({length:3}, (_, i) => typeof saved.insights?.[i] === 'string' ? saved.insights[i].slice(0, insightLimit) : ''),
      open: Array.from({length:3}, (_, i) => saved.open?.[i] === true)
    };
  } catch { return defaultPeer(); }
}
let peer = peerEnabled ? readPeer(team) : defaultPeer();
function savePeer() { write(`peer_${team}`, JSON.stringify(peer)); }
function insightKey(value) { return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); }
function insightSummary() {
  const seen = new Set();
  const errors = peer.insights.map(value => {
    const key = insightKey(value);
    if (!value.trim()) return '';
    if ([...key.matchAll(/\p{L}/gu)].length < 3) return 'כתבו תובנה במילים, לא רק סימן או מספר.';
    if (seen.has(key)) return 'התובנה הזו כבר מופיעה בכרטיס אחר. נסו תובנה שונה.';
    seen.add(key);
    return '';
  });
  return { count: seen.size, errors };
}
let wheelRotation = 0;
let wheelMove;
const wheel = $('discovery-wheel');
function settleWheel(animate = false) {
  wheelMove?.cancel(); wheelMove = null;
  const angle = (360 - (peer.card ?? 0) * 45) % 360;
  const from = wheelRotation;
  wheelRotation = animate ? Math.floor(from / 360) * 360 + 1080 + angle : angle;
  wheel.style.transform = `rotate(${wheelRotation}deg)`;
  if (animate && !noMotion()) wheelMove = wheel.animate([{transform:`rotate(${from}deg)`}, {transform:`rotate(${wheelRotation}deg)`}], {duration:690,easing:'cubic-bezier(.2,.65,.21,1)'});
  return wheelMove;
}
function revealPeer() {
  renderPeer();
  $('peer-card').removeAttribute('aria-busy');
  $('peer-draw').removeAttribute('aria-disabled');
  // Keep the text at full contrast throughout the card's turn.
  if (!noMotion()) $('peer-tile').animate([{transform:'perspective(560px) rotateY(-72deg) scale(.9)'}, {transform:'perspective(560px) rotateY(0deg) scale(1)'}],{duration:300,easing:'ease-out'});
}
function dealPeerCard() {
  if ($('peer-draw').hasAttribute('aria-disabled')) return;
  if (!peer.remaining.length) {
    peer.remaining = shuffle(peerPrompts.map((_, i) => i));
    if (peer.remaining.at(-1) === peer.card) peer.remaining.unshift(peer.remaining.pop());
  }
  peer.card = peer.remaining.pop();
  savePeer();
  const spin = settleWheel(true);
  if (spin) {
    $('peer-draw').setAttribute('aria-disabled', 'true');
    $('peer-card').setAttribute('aria-busy', 'true');
    $('mystery-more').hidden = true;
    $('mystery-open').hidden = true;
    spin.finished.then(() => { if (spin === wheelMove) revealPeer(); }).catch(() => {});
  } else revealPeer();
  cue();
}
function renderPeer() {
  if (!peerEnabled) return;
  text('peer-prompt', peerPrompts[peer.card] ?? 'איזו הפתעה מסתתרת בקלף הראשון?');
  text('peer-draw', peer.card === null ? 'סובבו לקלף גילוי' : 'סובבו לקלף הבא');
  text('peer-label', peer.card === null ? 'חפיסת גילוי עמיתות' : `קלף גילוי ${peer.card + 1} מתוך 8`);
  text('wheel-status', peer.card === null ? '8 קלפים בחפיסה' : peer.remaining.length ? `${peer.remaining.length} קלפים נשארו בסבב` : 'הסבב נגמר. בסיבוב הבא חפיסה חדשה.');
  $('swipe-note').hidden = peer.card === null;
  $('mystery-more').hidden = peer.card !== 3;
  $('mystery-open').hidden = peer.card !== 3;
  const {count, errors} = insightSummary();
  $('peer-discovery').toggleAttribute('data-core-ready', count === 3);
  text('synergy-count', count === 3 ? 'הושלם · 3 מתוך 3' : `${count} מתוך 3`);
  const missing = count === 2 ? 'נשארה תובנה אחת.' : count === 1 ? 'נשארו שתי תובנות.' : 'כתבו שלוש תובנות שונות כדי להמשיך.';
  text('synergy-feedback', count === 3 ? 'שלוש התובנות הושלמו. ענו על שאלת הסיום וסמנו את האישורים.' : missing);
  insightInputs.forEach((input, i) => {
    const toggle = insightToggles[i];
    const error = $(`insight-error-${i + 1}`);
    const open = peer.open[i];
    $(toggle.getAttribute('aria-controls')).hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('[data-insight-state]').textContent = errors[i] ? 'לבדוק' : peer.insights[i].trim() ? 'הושלם' : open ? 'לסגור' : 'להפוך';
    if (input.value !== peer.insights[i]) input.value = peer.insights[i];
    input.readOnly = Boolean(state.pass);
    input.setAttribute('aria-invalid', String(Boolean(errors[i])));
    error.hidden = !errors[i];
    if (error.textContent !== errors[i]) error.textContent = errors[i];
  });
}
let diagramVisible = false;
let lastCheckpoint = 0;

function readTeam(id) {
  try {
    const saved = JSON.parse(read(`team_${id}`));
    if (!saved || typeof saved !== 'object') return initial();
    const mode = Object.prototype.hasOwnProperty.call(DURATIONS, saved.mode) ? saved.mode : null;
    const flags = arr => Array.from({length:3}, (_, i) => arr?.[i] === true);
    return { ...initial(), mode, timer: mode && Number.isFinite(saved.timer?.startedAt) ? saved.timer : null,
      checks:flags(saved.checks), roles:flags(saved.roles), pass:['staff','activity'].includes(saved.pass) ? saved.pass : null,
      layout:Array.isArray(saved.layout) && saved.layout.length === 6 ? saved.layout : null,
      deck:Array.isArray(saved.deck) ? saved.deck.filter(n => Number.isInteger(n) && n >= 0 && n < 8) : [],
      card:Number.isInteger(saved.card) && saved.card >= -1 && saved.card < 8 ? saved.card : null,
      cardSnapshot:snapshotCard(saved.cardSnapshot),
      builder:Array.from({length:6}, (_,i) => shapes.includes(saved.builder?.[i]) ? saved.builder[i] : ''),
      pressure:Array.isArray(saved.pressure) ? [...new Set(saved.pressure.filter(i => Number.isInteger(i) && i >= 0 && i < pressureCards.length))].slice(0,2) : [],
      round: saved.round === 2 ? 2 : 1 };
  } catch { return initial(); }
}
function save() { state.timer = checkpoint(state.timer); write(`team_${team}`, JSON.stringify(state)); }
function setActive() { write('active_team', team); save(); }
function shuffle(values) {
  const copy = [...values];
  for (let i=copy.length-1; i>0; i--) { const j = Math.floor(Math.random()*(i+1)); [copy[i],copy[j]] = [copy[j],copy[i]]; }
  return copy;
}
const shapeNames = {circle:'עיגול',triangle:'משולש',square:'ריבוע',diamond:'מעוין',bar:'מלבן צר',arch:'קשת'};
const colors = ['#8f402e','#3f533d','#80581f','#6d5475','#305971','#8c5238'];
const colorNames = ['אדמדם','ירוק כהה','חום זהוב','סגול','כחול','חום נחושת'];
const forms = [
  [[65,58],[181,48],[290,61],[65,177],[181,190],[292,171]],
  [[72,59],[185,52],[283,72],[72,166],[185,182],[279,163]],
  [[75,70],[179,48],[286,64],[75,176],[179,197],[286,180]],
  [[71,55],[177,72],[286,55],[71,164],[177,187],[286,164]]
];
const backupCard = {
  tag:'כרטיס גיבוי', title:'לא מספיק מחשבים',
  prompt:'לארבע נערות יש שני מחשבים. איך תחלקו את הזמן כדי שכולן יכתבו קוד?',
  twist:'אחת הנערות צריכה לעזוב בעוד עשר דקות.'
};
const backupRounds = {
  architect:['רק האדריכלית רואה את התרשים. היא מתארת בקול, והשאר מציירות ומזהות הוראה שלא הייתה ברורה.', 'העבירו תפקידים. הבונות חוזרות על הוראה במילים שלהן ומבקשות הבהרה לפני שינוי הציור. בסוף השוו לתרשים.'],
  circle:['כל אחת מציעה צעד או בוחרת לעבור. גבשו הצעה ראשונה בלי לשתף מידע אישי.', 'העבירו תפקידים וקראו את הטוויסט. בדקו למי הפתרון לא נותן מענה ושפרו אותו.']
};
let content = null;
let deckStatus = 'loading';
const isText = value => typeof value === 'string' && value.trim().length > 0;
async function loadContent() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch('./data/social-circle.json', {signal:controller.signal});
    if (!response.ok) throw new Error('content unavailable');
    const candidate = await response.json();
    if (candidate.version !== 2 || !Array.isArray(candidate.dilemmas) || candidate.dilemmas.length !== 8 ||
      !candidate.dilemmas.every(card => snapshotCard(card)) ||
      !['architect','circle'].every(mode => Array.isArray(candidate.rounds?.[mode]) && candidate.rounds[mode].length === 2 && candidate.rounds[mode].every(isText))) {
      throw new Error('invalid content');
    }
    content = candidate;
    deckStatus = 'full';
  } catch {
    deckStatus = 'fallback';
  } finally {
    clearTimeout(timeout);
    updateCard(); updateClock();
  }
}

function makeLayout() {
  const points = forms[Math.floor(Math.random()*forms.length)];
  const palette = shuffle(colors);
  const prior = state.layout?.map(row => row[0]).join();
  let order;
  do { order = shuffle(shapes); } while (prior === order.join());
  return order.map((shape,i) => [shape, ...points[i], palette[i], Math.random() < .5 ? -18 : 18]);
}
function svgNode(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  return node;
}
function drawDiagram() {
  const description = svgNode('desc',{id:'diagram-description'});
  const positions = [];
  diagram.replaceChildren(description, svgNode('rect',{x:9,y:9,width:342,height:227,rx:14,fill:'#fbf4da',stroke:'#b3a479','stroke-width':2}));
  diagram.append(svgNode('path',{d:'M123 22v199m114-199v199M22 121h316',stroke:'#cbbb93','stroke-dasharray':'3 6',fill:'none'}));
  const shapesByTag = {
    circle:['circle',{cx:0,cy:0,r:23}], triangle:['path',{d:'m0-29 28 51h-56Z'}], square:['rect',{x:-23,y:-23,width:46,height:46,rx:2}],
    diamond:['path',{d:'m0-32 26 32-26 32-26-32Z'}], bar:['rect',{x:-34,y:-12,width:68,height:24,rx:3}], arch:['path',{d:'M-26 24V2a26 26 0 0 1 52 0v22Z'}]
  };
  for (const item of state.layout ?? []) {
    if (!Array.isArray(item)) continue;
    const [shape,x,y,color,angle] = item;
    if (!shapes.includes(shape) || !colors.includes(color) || ![x,y,angle].every(Number.isFinite)) continue;
    const [tag,attr] = shapesByTag[shape];
    const column = x < 123 ? 'משמאל' : x < 237 ? 'במרכז' : 'מימין';
    const row = y < 121 ? 'בשורה העליונה' : 'בשורה התחתונה';
    const tilt = shape === 'bar' ? `, הקצה הימני ${angle < 0 ? 'גבוה' : 'נמוך'} יותר` : '';
    positions.push(`${row} ${column}: ${shapeNames[shape]} בצבע ${colorNames[colors.indexOf(color)]}${tilt}`);
    diagram.append(svgNode(tag,{...attr,transform:`translate(${x} ${y}) rotate(${shape === 'bar' ? angle : 0})`,fill:color,'fill-opacity':'.16',stroke:color,'stroke-width':'4','stroke-linejoin':'round'}));
  }
  description.textContent = `גריד של שתי שורות ושלושה טורים. ${positions.join('. ')}.`;
  $('diagram-text-cells').replaceChildren(...positions.map(position => Object.assign(document.createElement('li'),{textContent:position})));
}
const clarify = $('clarify-practice');
const clarifyReply = $('clarify-reply');
const clarifyChoices = [...clarify.querySelectorAll('button[data-clarify]')];
const clarifyFeedback = {
  repeat:'זו בקשה טובה כשלא שמעתן. כאן שמעתן את ההוראה, אבל עדיין יש שני מקומות אפשריים. נסו לשאול על הצד.',
  side:'השאלה מבחינה בין שני המקומות. האדריכלית יכולה לענות: ״משמאל לריבוע״. עכשיו הבונות יכולות לחזור על ההוראה במילים שלהן.',
  color:'הצבע לא אומר באיזה צד לשים את העיגול. נסו שאלה על המיקום.'
};
function resetClarify() {
  clarifyChoices.forEach(button=>button.setAttribute('aria-pressed','false'));
  clarifyReply.textContent='';
}
clarify.addEventListener('toggle',()=>{
  if(!clarify.open) resetClarify();
  else if(diagramVisible) { diagramVisible=false; updateDiagram(); }
});
clarifyChoices.forEach(button=>button.addEventListener('click',()=>{
  clarifyChoices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
  clarifyReply.textContent=clarifyFeedback[button.dataset.clarify];
  const returnTop=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top ?? innerHeight;
  if(clarifyReply.getBoundingClientRect().bottom>returnTop) clarifyReply.scrollIntoView({block:'center',behavior:'instant'});
}));
const perspective=$('perspective-practice'), perspectiveViews=[...perspective.querySelectorAll('[data-seat-view]')];
const checkback=$('checkback-practice'), checkbackButtons=[...checkback.querySelectorAll('[data-checkback]')];
function resetCheckback(show=false) {
  checkback.hidden=!show;
  checkbackButtons.forEach(button=>button.setAttribute('aria-pressed','false'));
  text('checkback-status','');
  if(perspectiveCells.length) perspectiveCells.forEach(cell=>cell.removeAttribute('data-route-step'));
  text('checkback-step','');
}
checkbackButtons.forEach(button=>button.addEventListener('click',()=>{
  if(checkback.hidden || !perspective.open || diagramVisible) return;
  checkbackButtons.forEach(option=>option.setAttribute('aria-pressed',String(option===button)));
  text('checkback-status',button.dataset.checkback==='forward'?'נכון. שחזרתן את סדר הצעדים. אפשר לשאול: ״קודם לפנים ואז לימין שלך, נכון?״':'אותה משבצת, אבל הסדר התהפך. חזרו להוראה ובדקו מה נאמר קודם.');
  const forwardFirst=button.dataset.checkback==='forward';
  const halfway=seat==='far'?(forwardFirst?7:3):(forwardFirst?1:5);
  perspectiveCells.forEach((cell,i)=>cell.toggleAttribute('data-route-step',i===halfway));
  text('checkback-step',`במסלול שבחרתן עוברים קודם במשבצת ${halfway+1} (מסגרת מקווקוות), ומסיימים במשבצת ${seat==='far'?7:3}. נסו גם את הסדר השני והשוו.`);
  const reply=$('checkback-status');
  const returnTop=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top ?? innerHeight;
  if(reply.getBoundingClientRect().bottom>returnTop) reply.scrollIntoView({block:'center',behavior:'instant'});
}));
let seat='far';
const perspectiveCells=Array.from({length:9},(_,i)=>{
  const cell=document.createElement('button'); cell.type='button'; cell.className='button outline';
  cell.textContent=i===4?'★':String(i+1); cell.disabled=i===4;
  const place=`שורה ${Math.floor(i/3)+1}, טור ${i%3+1} משמאל`;
  cell.setAttribute('aria-label',i===4?`${place}, נקודת ההתחלה`:`${place}, משבצת ${i+1}`);
  cell.setAttribute('aria-pressed','false');
  cell.addEventListener('click',()=>selectPerspectiveCell(cell,i));
  return cell;
});
$('perspective-board').dir='ltr'; $('perspective-board').append(...perspectiveCells);
function selectPerspectiveCell(cell,i) {
  if(!perspective.open || diagramVisible) return;
  perspectiveCells.forEach(other=>{
    other.classList.toggle('outline',other!==cell); other.setAttribute('aria-pressed',String(other===cell));
  });
  const end=seat==='far'?6:2, other=seat==='far'?2:6;
  resetCheckback(i===end);
  text('perspective-reply',i===end?'בדיוק. כשמחליפים את נקודת המבט, גם הכיוון לפנים וגם הצד הימני מתהפכים.':i===other?'זה המקום מנקודת המבט של הקוראת השנייה. נסו לדמיין שאתן במקום של הקוראת שבחרתן.':'התחילו מהכוכב. חפשו קודם את הכיוון שלפנים, ורק אז את הימין של הקוראת.');
}
function resetPerspective(view='far') {
  seat=view;
  perspectiveViews.forEach(button=>{
    const on=button.dataset.seatView===seat;
    button.classList.toggle('outline',!on); button.setAttribute('aria-pressed',String(on));
  });
  perspectiveCells.forEach(cell=>{cell.classList.add('outline'); cell.setAttribute('aria-pressed','false');});
  text('perspective-view',seat==='far'?'הקוראת בקצה העליון מסתכלת כלפי מטה, אל המרכז.':'הקוראת בקצה התחתון מסתכלת כלפי מעלה, אל המרכז.');
  text('perspective-reply','');
  resetCheckback();
}
perspectiveViews.forEach(button=>button.addEventListener('click',()=>resetPerspective(button.dataset.seatView)));
perspective.querySelector(':scope > summary').addEventListener('click',()=>{
  if(perspective.open) resetPerspective();
  else if(diagramVisible) { diagramVisible=false; updateDiagram(); }
});
perspective.addEventListener('toggle',()=>{
  if(!perspective.open) resetPerspective();
  else if(diagramVisible) { diagramVisible=false; updateDiagram(); }
});
resetPerspective();
const board = $('builder-board');
const boardStatus = $('builder-feedback');
const rowHint = $('builder-rows'), rowStatus = $('builder-rows-feedback');
function clearBuilderFeedback() { boardStatus.textContent=''; rowStatus.textContent=''; rowHint.hidden=true; }

const builderFields = ['שורה עליונה','שורה תחתונה'].flatMap((row, r) => {
  const group = document.createElement('fieldset'); group.className = 'builder-row'; group.dir = 'ltr';
  const legend = document.createElement('legend'); legend.dir = 'rtl'; legend.textContent = row; group.append(legend);
  const fields = ['משמאל','במרכז','מימין'].map((column,c) => {
    const label = document.createElement('label'); label.className = 'builder-cell'; label.dir = 'rtl';
    const field = document.createElement('select');
    field.setAttribute('aria-label',`${row}, ${column}`);
    field.append(new Option('צורה',''),...shapes.map(shape => new Option(shapeNames[shape],shape)));
    field.addEventListener('change', () => {
      if (!state.layout) state.layout = makeLayout();
      state.builder[r*3+c] = field.value; save(); clearBuilderFeedback(); updateBuilder();
    });
    label.append(column,field); group.append(label); return field;
  });
  $('builder-grid').append(group); return fields;
});
function updateBuilder() {
  builderFields.forEach((field,i) => { if (field.value !== state.builder[i]) field.value = state.builder[i]; });
  const count = state.builder.filter(Boolean).length;
  $('builder-compare').disabled = state.round !== 2 || count !== 6 || !state.layout;
  text('builder-hint', state.round !== 2 ? 'ההשוואה תיפתח בסבב השני.' : count < 6 ? `בחרתן צורה ב־${count} מתוך 6 משבצות.` : 'בדקו כמה צורות נמצאות במיקום הנכון.');
}
board.addEventListener('toggle', () => {
  clearBuilderFeedback();
  if (board.open && diagramVisible) { diagramVisible=false; updateDiagram(); }
});
$('builder-compare').addEventListener('click', () => {
  if ($('builder-compare').disabled || !board.open || diagramVisible) return;
  const exact = state.builder.filter((choice,i) => choice === state.layout[i]?.[0]).length;
  rowStatus.textContent=''; rowHint.hidden=exact===6;
  boardStatus.textContent = exact === 6 ? 'כל שש הצורות במקום. איזו הוראה עזרה לכן?' : `${exact} מתוך 6 צורות במקום. חזרו על הוראה אחת ושנו משהו בלוח אם צריך.`;
  const returnLink = document.querySelector('body > .race-return-map');
  const statusBox = boardStatus.getBoundingClientRect();
  const returnBox = returnLink?.getBoundingClientRect();
  if (statusBox.bottom > (returnBox?.top ?? innerHeight)) boardStatus.scrollIntoView({block:'center',behavior:'instant'});
});
rowHint.addEventListener('click', () => {
  if(rowHint.hidden || $('builder-compare').disabled || !board.open || diagramVisible) return;
  const matches=state.builder.map((choice,i)=>choice===state.layout[i]?.[0]);
  const upper=matches.slice(0,3).filter(Boolean).length, lower=matches.slice(3).filter(Boolean).length;
  rowStatus.textContent=`בשורה העליונה: ${upper} מתוך 3. בשורה התחתונה: ${lower} מתוך 3. דברו על ההוראות בלי לפתוח את התרשים.`;
  const returnLink=document.querySelector('body > .race-return-map');
  if(rowStatus.getBoundingClientRect().bottom>(returnLink?.getBoundingClientRect().top ?? innerHeight)) rowStatus.scrollIntoView({block:'center',behavior:'instant'});
});
function updateDiagram() {
  diagram.toggleAttribute('hidden', !diagramVisible);
  $('diagram-text').hidden = !diagramVisible;
  $('diagram-note').hidden = diagramVisible;
  $('diagram-toggle').textContent = diagramVisible ? 'הסתרת תרשים' : 'הצגת תרשים';
  $('diagram-toggle').setAttribute('aria-expanded', String(diagramVisible));
  if (diagramVisible) {
    board.open = false; clarify.open=false; perspective.open=false; resetPerspective();
    diagram.setAttribute('aria-describedby', 'diagram-description');
    drawDiagram();
  } else {
    diagram.removeAttribute('aria-describedby');
    diagram.replaceChildren();
    $('diagram-text').open = false;
    $('diagram-text-cells').replaceChildren();
  }
}
function currentCard() {
  if (state.card === null) return null;
  return state.cardSnapshot ?? content?.dilemmas[state.card] ?? backupCard;
}
function dealCard() {
  if (!content) { state.card = -1; state.cardSnapshot = snapshotCard(backupCard); return; }
  if (!state.deck.length) {
    state.deck = shuffle(content.dilemmas.map((_,i)=>i));
    if (state.deck.at(-1) === state.card) state.deck.unshift(state.deck.pop());
  }
  state.card = state.deck.pop();
  state.cardSnapshot = snapshotCard(content.dilemmas[state.card]);
}
function rememberDilemma() {
  if (!currentCard()) dealCard();
  if (!state.cardSnapshot) state.cardSnapshot = snapshotCard(currentCard());
}
const listening=$('listening-order'), listeningReply=$('listening-reply');
const listeningCheck=$('listening-check'), listeningChoices=[...listening.querySelectorAll('[data-order-choice]')];
const actionLabels={light:'להדליק את האור',door:'לפתוח את הדלת',bell:'לצלצל בפעמון'};
let listeningActions=[];
const cardOrderPanel=$('listening-cards'), cardOrderCheck=$('card-order-check');
const cardOrderButtons=[...cardOrderPanel.querySelectorAll('[data-card-order]')];
const cardOrderLabels={tree:'עץ',moon:'ירח',star:'כוכב',cloud:'ענן'};
let cardOrder=[];
function paintCardOrder() {
  cardOrderButtons.forEach(button=>{
    const chosen=cardOrder.includes(button.dataset.cardOrder);
    button.setAttribute('aria-pressed',String(chosen)); button.classList.toggle('outline',!chosen);
  });
  cardOrderCheck.disabled=cardOrder.length!==cardOrderButtons.length;
  text('card-order-current',cardOrder.length?`הסדר שבחרתן: ${cardOrder.map((key,i)=>`${i+1}. ${cardOrderLabels[key]}`).join(' · ')}`:'עדיין לא בחרתן קלפים.');
}
function clearCardOrder() { cardOrder=[]; text('card-order-reply',''); paintCardOrder(); }
cardOrderPanel.addEventListener('toggle',()=>{if(!cardOrderPanel.open){clearCardOrder();cardOrderPanel.querySelectorAll('details').forEach(clue=>{clue.open=false;});}});
cardOrderButtons.forEach(button=>button.addEventListener('click',()=>{
  const key=button.dataset.cardOrder;
  cardOrder=cardOrder.includes(key)?cardOrder.filter(item=>item!==key):[...cardOrder,key];
  text('card-order-reply',''); paintCardOrder();
}));
cardOrderCheck.addEventListener('click',()=>{
  if(cardOrderCheck.disabled || cardOrderPanel.hidden || !cardOrderPanel.open) return;
  const pos=key=>cardOrder.indexOf(key), moon=pos('moon');
  text('card-order-reply',pos('tree')>pos('cloud')?'חזרו לרמז 1: האם העץ לפני הענן?':pos('star')+1!==pos('cloud')?'חזרו לרמז 2: יש רווח בין הכוכב לענן, או שהם הפוכים.':moon===0||moon===3?'חזרו לרמז 3: הירח לא יכול להיות בקצה.':'כל הרמזים מתאימים. הסבירו למה הירח בין העץ לכוכב.');
});
function paintListening() {
  listeningChoices.forEach(button=>{
    const chosen=listeningActions.includes(button.dataset.orderChoice);
    button.setAttribute('aria-pressed',String(chosen));
    button.classList.toggle('outline',!chosen);
  });
  listeningCheck.disabled=listeningActions.length!==listeningChoices.length;
  const order=listeningActions.map((key,i)=>`${i+1}. ${actionLabels[key]}`);
  text('listening-current',order.length?`הסדר שבחרתן: ${order.join(' · ')}`:'עדיין לא בחרתן פעולות.');
}
function clearListening() {
  listeningActions=[]; listeningReply.textContent='';
  cardOrderPanel.hidden=true; clearCardOrder();
  listening.querySelectorAll('details').forEach(clue=>{clue.open=false;}); paintListening();
}
function resetListening() { listening.open=false; clearListening(); }
listening.querySelector(':scope > summary').addEventListener('click',()=>{if(listening.open) clearListening();});
listening.addEventListener('toggle',()=>{if(!listening.open) clearListening();});
listeningChoices.forEach(button=>button.addEventListener('click',()=>{
  const action=button.dataset.orderChoice;
  listeningActions=listeningActions.includes(action)?listeningActions.filter(key=>key!==action):[...listeningActions,action];
  listeningReply.textContent=''; paintListening();
}));
listeningCheck.addEventListener('click',()=>{
  if(listeningCheck.disabled || !listening.open) return;
  const position=key=>listeningActions.indexOf(key);
  listeningReply.textContent=position('light')>position('door')?'בדקו שוב את הרמז הראשון: מה צריך לקרות לפני פתיחת הדלת?':position('door')>position('bell')?'בדקו שוב את הרמז השני: מה צריך לקרות לפני הצלצול?':'שני הרמזים מתאימים לסדר הזה. הסבירו למה אי אפשר להחליף בין שתי הפעולות האחרונות.';
  if(position('light')<position('door') && position('door')<position('bell')) cardOrderPanel.hidden=false;
  const returnTop=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top ?? innerHeight;
  if(listeningReply.getBoundingClientRect().bottom>returnTop) listeningReply.scrollIntoView({block:'center',behavior:'instant'});
});
paintListening();
const clueBounds=$('clue-bounds'), boundsNext=$('clue-bounds-next'), boundsClaim=$('clue-bounds-claim');
const boundsButtons=[...clueBounds.querySelectorAll('[data-clue-bounds]')];
const boundsRounds=[
  {claim:'העלה מופיע לפני הטיפה.', answer:'always', why:'תמיד. זה בדיוק מה שנאמר ברמז.'},
  {claim:'הפנס מופיע ראשון.', answer:'sometimes', why:'לפעמים. פנס, עלה, טיפה מתאים לרמז. גם עלה, טיפה, פנס מתאים.'},
  {claim:'הטיפה מופיעה ראשונה.', answer:'never', why:'אף פעם. אם הטיפה ראשונה, לא נשאר מקום לפניה לעלה.'}
];
let boundsStep=0;
function paintBounds() {
  text('clue-bounds-step',`טענה ${boundsStep+1} מתוך ${boundsRounds.length}`);
  boundsClaim.textContent=boundsRounds[boundsStep].claim;
  text('clue-bounds-status',''); boundsNext.hidden=true;
  boundsButtons.forEach(button=>{button.disabled=false;});
}
function resetBounds() { boundsStep=0; paintBounds(); }
function closeBounds() { clueBounds.open=false; resetBounds(); }
clueBounds.addEventListener('toggle',()=>{if(!clueBounds.open) resetBounds();});
$('puzzle-shelf').addEventListener('toggle',()=>{if(!$('puzzle-shelf').open) closeBounds();});
boundsButtons.forEach(button=>button.addEventListener('click',()=>{
  if(!clueBounds.open || button.disabled) return;
  const round=boundsRounds[boundsStep];
  if(button.dataset.clueBounds!==round.answer) {
    text('clue-bounds-status',button.dataset.clueBounds==='always'?'נסו למצוא סדר שמכבד את הרמז אבל לא את הטענה.':button.dataset.clueBounds==='never'?'נסו למצוא סדר אחד שמכבד גם את הרמז וגם את הטענה.':'כדי לענות לפעמים צריך שני סדרים שמתאימים לרמז: אחד עם הטענה ואחד בלעדיה.');
    return;
  }
  text('clue-bounds-status',round.why);
  boundsButtons.forEach(choice=>{choice.disabled=true;});
  boundsNext.textContent=boundsStep===boundsRounds.length-1?'התחילו מחדש':'לטענה הבאה';
  boundsNext.hidden=false;
  boundsNext.focus();
}));
boundsNext.addEventListener('click',()=>{
  if(!clueBounds.open || boundsNext.hidden) return;
  boundsStep=(boundsStep+1)%boundsRounds.length; paintBounds(); boundsButtons[0].focus();
});
paintBounds();
const clueFilter=$('clue-filter'), checkFilter=$('filter-check'), guessFilter=$('filter-guess');
const filterButtons=[...clueFilter.querySelectorAll('[data-filter-word]')];
const filterChoices=new Set();
function showFilteredChoices() {
  filterButtons.forEach(button=>{
    const chosen=filterChoices.has(button);
    button.setAttribute('aria-pressed',String(chosen)); button.classList.toggle('outline',!chosen);
  });
  checkFilter.disabled=filterChoices.size!==2;
}
const filterAnswers=[...guessFilter.querySelectorAll('[data-filter-guess]')];
function showGuessSelection(chosen=null) {
  filterAnswers.forEach(button=>{
    button.setAttribute('aria-pressed',String(button===chosen)); button.classList.toggle('outline',button!==chosen);
  });
}
function clearFilteredAnswer() { guessFilter.hidden=true; text('filter-guess-status',''); showGuessSelection(); }
function resetFilter() {
  filterChoices.clear(); clearFilteredAnswer(); text('filter-status',''); showFilteredChoices();
}
clueFilter.querySelector(':scope > summary').addEventListener('click',()=>{if(clueFilter.open) resetFilter();});
clueFilter.addEventListener('toggle',()=>{if(!clueFilter.open) resetFilter();});
filterButtons.forEach(button=>button.addEventListener('click',()=>{
  if(filterChoices.has(button)) filterChoices.delete(button);
  else if(filterChoices.size===2) { text('filter-status','כבר בחרתן שני רמזים. בטלו אחד כדי להחליף אותו.'); return; }
  else filterChoices.add(button);
  text('filter-status',''); clearFilteredAnswer(); showFilteredChoices();
}));
checkFilter.addEventListener('click',()=>{
  if(checkFilter.disabled || !clueFilter.open) return;
  const [first,second]=filterChoices;
  const identical=first.dataset.filterWord===second.dataset.filterWord;
  text('filter-status',identical?'נכון, ״סיבוב״ הופיע פעמיים. השתמשו רק בשני הרמזים שנשארו: מחט וצפון.':'אלה שני רמזים שונים. חפשו מילה שחזרה בדיוק.');
  guessFilter.hidden=!identical;
});
const clueResponses={map:'מפה יכולה להראות צפון, אבל אין בה מחט.',compass:'נכון. מחט של מצפן מצביעה לכיוון צפון.',sewing:'בערכת תפירה יש מחט, אבל היא לא מצביעה לצפון.'};
filterAnswers.forEach(button=>button.addEventListener('click',()=>{
  showGuessSelection(button); text('filter-guess-status',clueResponses[button.dataset.filterGuess]);
}));
const budget=$('question-budget'), budgetQuestions=[...budget.querySelectorAll('[data-budget-ask]')], budgetTags=[...budget.querySelectorAll('[data-budget-tag]')];
const asked=new Map(), budgetNext=$('budget-next');
const tag=(shape,mark,place='א׳')=>({shape,mark,place});
const budgetRounds=[
  {tags:[tag('עיגול','כוכב'),tag('עיגול','ירח'),tag('משולש','כוכב'),tag('משולש','ירח')], answer:2},
  {tags:[tag('משולש','כוכב'),tag('משולש','ירח'),tag('משולש','כוכב','ב׳'),tag('משולש','ירח','ב׳')], answer:3},
  {tags:[tag('עיגול','ירח'),tag('ריבוע','ירח'),tag('עיגול','ירח','ב׳'),tag('ריבוע','ירח','ב׳')], answer:1}
];
let budgetRound=0;
const budgetCase=()=>budgetRounds[budgetRound];
const budgetAnswer=()=>budgetCase().tags[budgetCase().answer];
const budgetRemaining=()=>budgetTags.filter((_,i)=>[...asked.keys()].every(key=>budgetCase().tags[i][key]===budgetAnswer()[key]));
function tagLabel(option) { return `${option.shape} עם ${option.mark}${budgetRound===0?'':` בקופסה ${option.place}`}`; }
function budgetAnswerText(key) {
  const value=budgetAnswer()[key];
  return key==='place'?`התג בקופסה ${value}.`:key==='shape'?`לתג יש צורת ${value}.`:`על התג יש ${value}.`;
}
function paintBudget() {
  const remaining=budgetRemaining();
  const questionsLeft=['לא נשארו שאלות','נשארה שאלה אחת','נשארו שתי שאלות'][2-asked.size];
  const tagsLeft=remaining.length===1?'תג אפשרי אחד':`${remaining.length} תגים אפשריים`;
  text('budget-round',`חידה ${budgetRound+1} מתוך ${budgetRounds.length}`);
  text('budget-count',`${questionsLeft} · ${tagsLeft}`);
  budgetQuestions.forEach(button=>{
    button.disabled=asked.size===2 || asked.has(button.dataset.budgetAsk);
    button.classList.toggle('outline',!asked.has(button.dataset.budgetAsk));
  });
  const list=$('budget-clues');
  list.replaceChildren(...Array.from(asked.values(),note=>{
    const item=document.createElement('li'); item.textContent=note; return item;
  }));
  list.hidden=asked.size===0;
  budgetTags.forEach((button,i)=>{
    button.textContent=tagLabel(budgetCase().tags[i]);
    button.disabled=asked.size===0 || !remaining.includes(button);
  });
}
function resetBudget(first=false) {
  if(first) budgetRound=0;
  asked.clear(); text('budget-status',''); budgetNext.hidden=true; paintBudget();
}
budget.querySelector(':scope > summary').addEventListener('click',()=>{if(budget.open) resetBudget(true);});
budget.addEventListener('toggle',()=>{if(!budget.open) resetBudget(true);});
$('budget-reset').addEventListener('click',()=>{resetBudget();budgetQuestions[0].focus();});
budgetNext.addEventListener('click',()=>{
  if(budgetNext.hidden || !budget.open) return;
  budgetRound=(budgetRound+1)%budgetRounds.length; resetBudget(); budgetQuestions[0].focus();
});
budgetQuestions.forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled || !budget.open) return;
  const key=button.dataset.budgetAsk, before=budgetRemaining().length;
  asked.set(key,'');
  const remaining=budgetRemaining(), removed=before-remaining.length;
  const note=`${budgetAnswerText(key)} ${removed===0?'השאלה לא פסלה אף תג.':removed===1?'השאלה פסלה תג אחד.':`השאלה פסלה ${removed} תגים.`}`;
  asked.set(key,note); paintBudget();
  text('budget-status',remaining.length===1?'נשאר רק תג אחד שתואם לכל התשובות. בחרו בו.':asked.size===2?'נשאר יותר מתג אחד והשתמשתן בשתי השאלות. אפסו ובחרו שתי שאלות שעוזרות להבדיל בין התגים.':note);
  (remaining.length===1?remaining[0]:asked.size===2?$('budget-reset'):budgetQuestions.find(question=>!question.disabled))?.focus();
}));
budgetTags.forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled || !budget.open) return;
  if(budgetRemaining().length!==1) {
    text('budget-status','התג מתאים למה ששמעתן, אבל יש עוד תג מתאים. אי אפשר לדעת בוודאות בלי שאלה נוספת.'); return;
  }
  text('budget-status',budgetRound===0?'מצאתן את המשולש עם הכוכב. הצורה והסמל יחד השאירו רק אפשרות אחת.':`מצאתן את התג: ${tagLabel(budgetAnswer())}. שתי התשובות יחד השאירו רק אפשרות אחת.`);
  budgetNext.textContent=budgetRound===budgetRounds.length-1?'לחידה הראשונה':'לחידה הבאה'; budgetNext.hidden=false;
}));
paintBudget();
function updatePressure() {
  const challenge = $('pressure-challenge');
  const enabled = state.mode === 'circle' && state.round === 2 && Boolean(currentCard()) && !state.pass;
  challenge.hidden = !enabled;
  if (!enabled) { challenge.open = false; return; }
  const count = state.pressure.length;
  $('pressure-cards').hidden = count === 0;
  $('pressure-second-line').hidden = count < 2;
  text('pressure-first', pressureCards[state.pressure[0]] ?? '');
  text('pressure-second', pressureCards[state.pressure[1]] ?? '');
  text('pressure-action', count === 1 ? 'תקנו את ההצעה כך שתתאים גם להפתעה הזאת.' : count === 2 ? 'התוכנית צריכה להתאים לשתיהן. מה השארתן מהרעיון המקורי, ומה שיניתן?' : '');
  const draw = $('pressure-draw');
  draw.setAttribute('aria-disabled', String(count === 2));
  text('pressure-draw', count === 0 ? 'שלפו הפתעה ראשונה' : count === 1 ? 'שלפו הפתעה שנייה' : 'שתי ההפתעות פתוחות');
}
function updateCard() {
  const card = currentCard();
  $('dilemma-tag').textContent = card?.tag ?? 'חפיסת החלטות';
  $('dilemma-title').textContent = card?.title ?? 'שלפו כרטיס ראשון';
  $('dilemma-prompt').textContent = card?.prompt ?? 'כאן יופיע הכרטיס שתקריאו.';
  $('draw').textContent = card ? 'שליפת כרטיס נוסף' : 'שליפת כרטיס';
  $('draw').disabled = deckStatus === 'loading' || (hasRounds && Boolean(state.timer || state.pass)) || (deckStatus === 'fallback' && Boolean(card));
  $('draw-lock').hidden = !$('draw').disabled;
  text('draw-lock', deckStatus === 'loading' ? 'המתינו שהכרטיסים ייטענו.' : state.timer || state.pass ? 'אפשר להחליף כרטיס רק לפני שמפעילות את הטיימר. בסבב השני ממשיכות עם אותו כרטיס.' : 'כבר יש לכן כרטיס. המשיכו איתו.');
  if ($('twist')) {
    $('twist').hidden = state.round !== 2 || !card;
    $('twist-text').textContent = state.round === 2 ? card?.twist ?? '' : '';
  }
  const revision = $('decision-revision');
  revision.hidden = state.mode !== 'circle' || state.round !== 2 || !card || Boolean(state.pass);
  if (revision.hidden) revision.querySelectorAll('details[open]').forEach(panel => { panel.open = false; });
  updatePressure();
}
const activityNames = {architect:'אדריכליות בעיניים עצומות', circle:'מעגל ההחלטות'};
const roundSteps = {
  architect:[
    ['בחרו אדריכלית שתפתח את התרשים.', 'האדריכלית מתארת את הצורות ואת המקום שלהן.', 'הבונות מציירות בדף או בוחרות צורות בלוח הטלפון. ציינו מה לא היה ברור.'],
    ['חזרו על הוראה אחת במילים שלכן.', 'בחרו פרט אחד שלא היה ברור. למשל: ״העיגול בתוך הריבוע או לידו?״', 'אחרי ההבהרה, תקנו את הציור או את הלוח. בסוף השוו לתרשים.']
  ],
  circle:[
    ['מובילת הסבב, שלפי כרטיס וקראי אותו בקול.', 'כל אחת יכולה להציע רעיון או לעבור. לפני שעונות, חזרו בקצרה על מה ששמעתן.', 'המתעדת מסכמת הצעה אחת ומספרת למי היא עוזרת.'],
    ['קראו את הטוויסט שבכרטיס.', 'בדקו אם הפתרון משאיר מישהי בחוץ ושנו אותו אם צריך.', 'נסחו יחד משפט פעולה אחד, בלי שמות או פרטים אישיים.']
  ]
};
function updateRound(time, duration) {
  if (!hasRounds || !state.mode) return;
  const second = state.round === 2;
  const button = $('rotate-roles');
  text('round-label', second ? 'סבב שני: מקשיבות אחרת' : 'סבב ראשון: מקשיבות');
  text('round-instruction', (content?.rounds ?? backupRounds)[state.mode][state.round - 1]);
  const [action, ...steps] = roundSteps[state.mode][state.round - 1];
  text('round-action', state.mode === 'circle' && !second && state.card !== null ? 'הקריאו את הכרטיס בקול.' : action);
  const list = $('round-steps');
  const roundKey = `${state.mode}-${state.round}`;
  if (list.dataset.round !== roundKey) {
    list.dataset.round = roundKey;
    list.replaceChildren(...steps.map(step => Object.assign(document.createElement('li'), {textContent:step})));
  }
  button.hidden = second || Boolean(state.pass);
  button.disabled = !state.timer || time < ROTATE_MS;
  $('rotate-note').hidden = button.hidden;
  text('rotate-note', !state.timer ? 'הפעילו את הטיימר. ההחלפה תיפתח אחרי 30 שניות.' : time < ROTATE_MS ? 'חכו עד שיעברו 30 שניות מתחילת הסבב.' : time < duration / 2 ? 'בסיום הסבב, העבירו כל תפקיד לחברה הבאה בכיוון השעון.' : 'עבר חצי מהזמן. העבירו כל תפקיד לחברה הבאה בכיוון השעון.');
}
function text(id, value) { if ($(id).textContent !== value) $(id).textContent = value; }
function updateClock() {
  const duration = DURATIONS[state.mode] || 0;
  const time = elapsed(state.timer);
  text('clock', clockText(duration - time));
  const activityStarted = Boolean(state.timer);
  $('data-loading').hidden = state.mode !== 'circle' || deckStatus !== 'loading';
  $('data-fallback').hidden = state.mode !== 'circle' || deckStatus !== 'fallback';
  if (!$('data-fallback').hidden) text('data-fallback', state.cardSnapshot && state.card >= 0
    ? 'החפיסה לא נטענה, אבל הכרטיס שבחרתן נשמר. אפשר להמשיך איתו.'
    : 'החפיסה לא נטענה. אפשר להמשיך עם כרטיס הגיבוי.');
  $('start').hidden = !state.mode || activityStarted || Boolean(state.pass);
  $('start').disabled = state.mode === 'circle' && deckStatus === 'loading';
  text('clock-status', !activityStarted ? ($('start').disabled ? 'טוענות את כרטיסי ההחלטות…' : 'כשכולן מוכנות, הפעילו את השעון פעם אחת לשני הסבבים.') : time < duration ? (state.mode === 'architect' && state.round === 2 && (duration - time) <= 60_000 ? 'דקה אחרונה. פתחו והשוו לתרשים.' : hasRounds && state.round === 1 && time >= duration / 2 ? 'עברה מחצית הזמן. העבירו תפקידים והתחילו סבב שני.' : 'הפעילות בעיצומה. הטלפון יכול לנוח.') : 'הזמן נגמר. סגרו את הפעילות יחד.');
  updateRound(time, duration);
  $('checklist').disabled = !activityStarted || Boolean(state.pass);
  $('unlock').hidden = Boolean(state.pass);
  const needInsights = peerEnabled ? 3 - insightSummary().count : 0;
  const needChecks = state.checks.filter(check => !check).length;
  $('unlock').disabled = Boolean(state.pass) || needInsights > 0 || !readyForPass(time, state.checks, GATE_MS);
  const missing = [];
  if (!activityStarted) missing.push('הפעילו את הטיימר במסך הסבב');
  else if (time < GATE_MS) missing.push('חכו שתעבור דקה מתחילת הפעילות');
  if (needInsights) missing.push(needInsights === 1 ? 'כתבו עוד תובנה אחת' : `כתבו עוד ${needInsights} תובנות שונות`);
  if (needChecks) missing.push(needChecks === 1 ? 'סמנו עוד אישור אחד' : `סמנו עוד ${needChecks} אישורים`);
  $('finish-note').hidden = Boolean(state.pass);
  text('finish-note', missing.length ? `${missing.join(' · ')}.` : 'אפשר לפתוח את קוד המעבר.');
  if (!demo && activityStarted && performance.now() - lastCheckpoint >= 5000) { lastCheckpoint = performance.now(); save(); }
}
function renderScreen() {
  const display = view ?? (state.pass ? 'result' : state.mode ? 'play' : 'choice');
  $('choice').hidden = display !== 'choice';
  $('play').hidden = display !== 'play';
  $('wrapup').hidden = display !== 'wrapup';
  $('switch-activity').hidden = Boolean(state.timer || state.pass);
  $('back-to-round').hidden = Boolean(state.pass);
  $('open-wrapup').classList.toggle('outline', state.round === 1);
  text('selected-route', state.mode ? `נבחר: ${activityNames[state.mode]}` : '');
  updateAssist();
}
function moveTo(screen, target) {
  view = screen;
  renderScreen();
  $(target).focus();
}
function assistStep() {
  if (demo || state.pass) return null;
  const display = view ?? (state.mode ? 'play' : 'choice');
  if (display === 'choice' || display === 'wrapup') return display;
  return state.timer ? `round-${state.round}` : 'roles';
}
const assists = [['choice',['choice']],['roles',['roles']],['play-sheet',['round-1','round-2']],['wrapup',['wrapup']]].map(([id,steps])=>[
  window.RaceAssist?.mount($(id), {
    current: () => steps.includes(assistStep()) ? assistStep() : null,
    advance: step => {
      if (step === 'choice') {
        state.mode ||= 'circle'; view='play'; save(); render(); $('roles-heading').focus();
      } else if (step === 'roles') {
        if (state.mode === 'circle') rememberDilemma();
        state.timer = startTimer(); save(); render(); $('round-label').focus();
      } else if (step === 'round-1') {
        state.round = 2; diagramVisible=false; save(); render(); $('round-label').focus();
      } else if (step === 'round-2') moveTo('wrapup','peer-heading');
      else if (step === 'wrapup') pass('staff');
    },
  }),steps
]);
function updateAssist() {
  for (const [button,steps] of assists) if (button) button.hidden = !steps.includes(assistStep());
}
$('switch-activity').addEventListener('click', () => moveTo('choice','choose-heading'));
$('open-wrapup').addEventListener('click', () => moveTo('wrapup','peer-heading'));
$('back-to-round').addEventListener('click', () => moveTo('play','round-label'));
function render() {
  renderScreen();
  $('team-label').textContent = `צוות ${team}`;
  buttons.forEach(btn => {
    const selected = btn.dataset.mode === state.mode;
    btn.setAttribute('aria-pressed', String(selected));
    btn.querySelector('[data-mode-state]').hidden = !selected;
    btn.disabled = Boolean(state.timer || state.pass) && !selected;
  });
  roles.forEach((role,i) => { role.open = state.roles[i]; });
  checks.forEach((check,i) => { check.checked = state.checks[i]; });
  $('activity').hidden = !state.mode;
  $('diagram-new').disabled = hasRounds && Boolean(state.timer || state.pass);
  $('diagram-lock').hidden = !$('diagram-new').disabled;
  ['architect','circle'].forEach(id => { $(id).hidden = state.mode !== id; });
  updateDiagram(); updateBuilder(); updateCard(); renderPeer(); updateClock(); renderPass();
}
function renderPass(focus = false) {
  $('practice-05').hidden = demo || !state.pass;
  showPass({result:$('result'),code:$('pass-code'),message:$('result-message'),method:state.pass,focus});
}
function pass(method) {
  if (state.pass) return renderPass(true);
  state.pass = method; view = null; save();
  if (!demo) { markStationComplete(storageFailure); void reportProgress(); }
  render(); renderPass(true);
  feedbackPulse();
  cue('success');
  celebrate();
  toast(method === 'staff' ? 'המדריכה אישרה את המעבר.' : 'תחנה 05 הושלמה. קוד המעבר מוכן.');
}
buttons.forEach(btn => btn.addEventListener('click', () => {
  if (state.timer || state.pass) return;
  state.mode = btn.dataset.mode; view = null; diagramVisible = false; clarify.open=false; perspective.open=false; resetPerspective(); resetListening(); closeBounds(); clueFilter.open=false; resetFilter(); budget.open=false; resetBudget(true); $('puzzle-shelf').open=false; save();
  transition(() => { render(); $('roles-heading').focus(); }); cue();
}));
roles.forEach((role,i) => role.addEventListener('toggle', () => {
  if (state.roles[i] !== role.open) { state.roles[i] = role.open; save(); }
}));
checks.forEach((check,i) => check.addEventListener('change', () => { state.checks[i]=check.checked; save(); updateClock(); }));
$('start').addEventListener('click', () => {
  if (!state.mode || state.timer || state.pass || (state.mode === 'circle' && deckStatus === 'loading')) return;
  if (state.mode === 'circle') rememberDilemma();
  state.timer = startTimer(); save(); render(); $('round-label').focus(); cue(); toast('הטיימר התחיל.');
});
$('rotate-roles')?.addEventListener('click', () => {
  if (!state.timer || state.round !== 1 || state.pass || elapsed(state.timer) < ROTATE_MS) return;
  state.round = 2;
  diagramVisible = false;
  save(); render(); $('round-label').focus(); cue(); toast('התפקידים הוחלפו. סבב שני התחיל.');
});
$('diagram-toggle').addEventListener('click', () => {
  if (!state.layout) { state.layout = makeLayout(); save(); }
  diagramVisible = !diagramVisible; updateDiagram();
});
$('diagram-new').addEventListener('click', () => {
  if (hasRounds && (state.timer || state.pass)) return;
  state.layout = makeLayout(); state.builder.fill(''); boardStatus.textContent = ''; save(); updateDiagram(); updateBuilder();
});
$('draw').addEventListener('click', () => {
  if ($('draw').disabled) return;
  dealCard(); save(); updateCard(); cue();
});
$('pressure-draw').addEventListener('click', () => {
  if ($('pressure-challenge').hidden || state.pressure.length >= 2) return;
  const remaining = pressureCards.map((_, i) => i).filter(i => !state.pressure.includes(i));
  state.pressure.push(remaining[Math.floor(Math.random() * remaining.length)]);
  save(); updatePressure(); cue();
});
$('peer-draw')?.addEventListener('click', dealPeerCard);
insightToggles.forEach((toggle, i) => toggle.addEventListener('click', () => {
  peer.open[i] = !peer.open[i]; savePeer(); renderPeer();
  if (peer.open[i] && !state.pass) {
    if (!noMotion()) toggle.closest('.insight-card').animate([{transform:'perspective(480px) rotateY(-45deg)'},{transform:'perspective(480px) rotateY(0deg)'}],{duration:210,easing:'ease-out'});
    insightInputs[i].focus();
  }
}));
insightInputs.forEach((input, i) => input.addEventListener('input', () => {
  if (state.pass) return;
  peer.insights[i] = input.value.slice(0, insightLimit);
  savePeer(); renderPeer(); updateClock();
}));
$('unlock').addEventListener('click', () => {
  if ((!peerEnabled || insightSummary().count === 3) && readyForPass(elapsed(state.timer), state.checks, GATE_MS)) pass('activity');
});
bindGatekeeper({logo:$('staff-logo'),dialog:$('staff-dialog'),form:$('staff-form'),input:$('staff-pin'),error:$('staff-error'),close:$('staff-close'),onStaffPass:()=>$('staff-menu').showModal()});
$('staff-release').addEventListener('click', () => { $('staff-menu').close(); if (!demo) pass('staff'); });
function clearSpin() { settleWheel(); $('peer-draw').removeAttribute('aria-disabled'); $('peer-card').removeAttribute('aria-busy'); }
function demoScene(scene) {
  if (!demo) return;
  state = initial(); peer = defaultPeer(); view = null; diagramVisible = false;
  if (scene !== 'welcome') {
    state.mode = 'circle'; dealCard(); state.timer = startTimer(); state.timer.elapsed = 80_000; state.round = 2; state.checks.fill(true);
    peer.card = 3; peer.remaining = [0,1,2,4,5,6,7]; peer.insights = ['הקשבנו לפני שענינו', 'כל אחת קיבלה זמן', 'מצאנו פתרון ביחד'];
  }
  if (scene === 'result') state.pass = 'activity';
  clearSpin(); render();
  $(scene === 'welcome' ? 'page-title' : scene === 'play' ? 'roles-heading' : 'result').scrollIntoView({block:'start'});
}
$('staff-demo').addEventListener('click', () => {
  $('staff-menu').close();
  if (!demo) {
    demoSnapshot = {state,peer,view}; demo = true; diagramVisible = false;
    window.dispatchEvent(new Event('station05-demo'));
    $('demo-banner').hidden = false; $('change-team').disabled = true; $('staff-release').disabled = true;
  }
  demoScene('welcome');
});
for (const scene of ['welcome','play','result']) $(`demo-${scene}`).addEventListener('click', () => demoScene(scene));
$('demo-exit').addEventListener('click', () => {
  if (!demo) return;
  ({state,peer,view} = demoSnapshot); demoSnapshot = null; demo = false; diagramVisible = false;
  window.dispatchEvent(new Event('station05-demo'));
  $('demo-banner').hidden = true; $('change-team').disabled = false; $('staff-release').disabled = false;
  clearSpin(); render(); $('staff-logo').focus();
});
function switchTeam(id) {
  board.open = false; clarify.open=false; resetClarify(); perspective.open=false; resetPerspective(); boardStatus.textContent = ''; resetListening(); closeBounds(); clueFilter.open=false; resetFilter(); budget.open=false; resetBudget(true); $('puzzle-shelf').open=false;
  save(); team = id; state = readTeam(team); peer = peerEnabled ? readPeer(team) : defaultPeer(); view = null; diagramVisible = false;
  const url = new URL(location.href); url.searchParams.set('teamId', team); history.replaceState(null, '', url);
  clearSpin(); setActive(); $('team-dialog').close(); render(); $('page-title').scrollIntoView({block:'start'});
}
$('change-team').addEventListener('click', () => { $('team-input').value = ''; $('team-input').setCustomValidity(''); $('team-dialog').showModal(); });
$('close-team').addEventListener('click', () => $('team-dialog').close());
$('new-team').addEventListener('click', () => switchTeam(newId()));
$('team-input').addEventListener('input', e => e.target.setCustomValidity(''));
$('team-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('team-input'); const id = input.value.trim().toUpperCase();
  if (validTeam(id) && read(`team_${id}`)) switchTeam(id);
  else { input.setCustomValidity('לא נמצא צוות עם המזהה הזה במכשיר.'); input.reportValidity(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && diagramVisible) { diagramVisible = false; updateDiagram(); }
  save(); updateClock();
});
window.addEventListener('pagehide', save);
setupV4();
setupWheel(dealPeerCard); settleWheel(); setupExtras(() => demo); setupProgress(() => demo);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
  if (!noMotion()) return;
  document.getAnimations().forEach(animation => animation.cancel());
  if ($('peer-draw').hasAttribute('aria-disabled')) { clearSpin(); renderPeer(); }
});
setActive(); render(); setInterval(updateClock, 250);
loadContent();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

// A quiet, contextual two-step hint. Delayed until a team stays on a task.
(function timedHints() {
  'use strict';
  const phases = [
  {
    "selector": "#play",
    "hints": [
      "התחלקו בתפקידים כך שלכל אחת יהיה רגע לדבר או להקשיב בתור.",
      "אם משהו לא מתקדם, עצרו לסבב קצר: מה שמעתי עד עכשיו, ולמי עדיין לא היה תור?"
    ]
  },
  {
    "selector": "#choice",
    "hints": [
      "בחרו מסלול לפי מה שעוד לא ניסיתן: לבנות יחד או להקשיב בתור.",
      "אחרי שבחרתן, חפשו את התפקידים ובחרו איך לחלק אותם ביניכן."
    ]
  }
];
  const main = document.querySelector('main');
  if (!main) return;
  const block = document.createElement('div');
  block.id = 'station-hint'; block.hidden = true;
  const button = document.createElement('button');
  button.className = 'button outline'; button.type = 'button'; button.setAttribute('aria-controls', 'station-hint-copy');
  const text = document.createElement('p');
  text.id = 'station-hint-copy'; text.setAttribute('role', 'status');
  block.append(button, text);
  let current, host, index, timer, syncPending = false;
  function visible(selector) {
    const element = document.querySelector(selector);
    return element && !element.closest('[hidden], [inert]') && element.getClientRects().length ? element : null;
  }
  function arm() {
    clearTimeout(timer);
    if (!current || !block.hidden) return;
    timer = setTimeout(() => { if (current && host?.isConnected) block.hidden = false; }, 180000);
  }
  function sync() {
    const paused = Boolean(visible('#result') || visible('#demo-banner'));
    const candidate = paused ? null : phases.find(({ selector }) => visible(selector));
    const nextHost = candidate && visible(candidate.host || candidate.selector);
    if (candidate === current && nextHost === host) return;
    current = candidate; host = nextHost; index = 0;
    block.hidden = true; button.textContent = 'צריכות רמז?'; text.textContent = '';
    button.removeAttribute('aria-disabled');
    if (host) host.append(block);
    arm();
  }
  button.addEventListener('click', () => {
    if (!current || index >= current.hints.length) return;
    text.textContent = current.hints[index++];
    if (index === current.hints.length) {
      button.setAttribute('aria-disabled', 'true'); button.textContent = 'קיבלתן שני רמזים';
    } else button.textContent = 'רמז נוסף';
  });
  for (const kind of ['click','input']) main.addEventListener(kind, event => {
    if (!block.contains(event.target)) arm();
  });
  new MutationObserver(() => {
    if (syncPending) return;
    syncPending = true;
    requestAnimationFrame(() => { syncPending = false; sync(); });
  }).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'inert'] });
  sync();
})();
