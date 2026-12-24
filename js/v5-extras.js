const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const triviaBank = [
  ['איך תדעו שהבנתן הנחיה?', ['תחזרו עליה במילים שלכן', 'תעברו מיד להנחיה הבאה', 'תגידו כן גם אם לא ברור'], 0],
  ['מישהי בצוות מעדיפה לא לענות. מה עושים?', ['מנחשות במקומה', 'נותנות לה לעבור בלי לחץ', 'שואלות שוב עד שתענה'], 1],
  ['מה עוזר כשלא כולן דיברו עדיין?', ['מי שענתה מדברת שוב', 'מסיימות דיון בלי לבדוק', 'מזמינות את מי שרוצה להוסיף'], 2]
];
export const noMotion = () => reduced.matches;
function local(key) { try { return localStorage.getItem(key); } catch { return null; } }
export function raceName() { return local('nitzanim_v1_team_name')?.trim().slice(0, 80) || ''; }
export function feedbackPulse() { if (!noMotion()) { try { navigator.vibrate?.(45); } catch {} } }

export function setupWheel(onSwipe) {
  const wheel = $('discovery-wheel');
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const number = document.createElement('span');
    number.textContent = String(i + 1);
    number.style.left = `${50 + 35 * Math.sin(angle)}%`;
    number.style.top = `${50 - 35 * Math.cos(angle)}%`;
    wheel.append(number);
  }
  const tile = $('peer-tile');
  let start;
  tile.addEventListener('pointerdown', event => { if (event.isPrimary && event.pointerType !== 'mouse') start = [event.pointerId, event.clientX, event.clientY]; });
  tile.addEventListener('pointercancel', () => { start = null; });
  tile.addEventListener('pointerup', event => {
    if (!start || start[0] !== event.pointerId) return;
    const x = Math.abs(event.clientX - start[1]), y = Math.abs(event.clientY - start[2]);
    start = null;
    if (x >= 55 && x > y * 1.35) onSwipe();
  });
}

function setupMystery() {
  const dialog = $('mystery-dialog');
  const answer = $('mystery-answer');
  const fiction = $('mystery-fiction');
  const fictionDeck = [
    {clue:'ביום הראשון במחנה לא הכרתי את השבילים. בערב כבר יכולתי להראות לכל הקבוצה איפה חדר האוכל בלי לומר מילה.', choices:['סורגת הכפר','מציירת המפות','אספנית הצלילים'], answer:1, why:'אפשר להראות דרך בעזרת מפה, גם בלי לדבר.'},
    {clue:'האור כבה על הבמה, ובכל זאת הצוות ידע בדיוק מתי להיכנס. נתתי סימן שנשמע כמו שלוש טיפות גשם.', choices:['מסדרת התלבושות','טכנאית התאורה','יוצרת הצלילים'], answer:2, why:'רמז הקול עזר לצוות גם כשלא ראו את הבמה.'},
    {clue:'לכל הצוות היו רק חתיכות קרטון. שיניתי את צורתן, והן החזיקו יחד גשר קטן בלי דבק.', choices:['בונת הדגמים','מספרת הסיפורים','מדריכת המסלולים'], answer:0, why:'החיבור בין חלקים ללא דבק מתאים לבנייה של דגם.'},
    {clue:'שתי דמויות ביקשו דברים שונים. חזרתי בקול על מה שכל אחת אמרה, ורק אז הן מצאו מה שתיהן רוצות.', choices:['אוספת החידות','מגשרת הצוות','שומרת הזמן'], answer:1, why:'המגשרת משתמשת בהקשבה כדי למצוא מה משותף לשני הצדדים.'}
  ];
  const extraClues = [
    'על המחברת שלי יש סימנים לשבילים שאפשר לעקוב אחריהם באצבע.',
    'לא נגעתי במתג התאורה. את הסימן השמעתי בדפיקות על שולחן.',
    'גזרתי לשוניות קטנות והשחלתי כל אחת לתוך חריץ.',
    'לא אמרתי מי צודקת. שאלתי מה הדבר שחשוב לשתיהן.'
  ];
  const replyDeck = [
    {line:'אני מכירה רק את הדרך לחדר האוכל. את שאר השבילים אני עדיין לומדת.', options:['מכירה דרך אחת? תרצי שנגלה יחד עוד דרך?','יש לי מפה, אז נמשיך בלי לעצור.','כל השבילים פשוטים, אין צורך להתעכב.'], answer:0, why:'התגובה חוזרת על מה שנאמר ושואלת לפני שמציעה עזרה.'},
    {line:'בדקתי שהסימן נשמע מהבמה, אבל אני לא בטוחה ששמעו אותי מאחורה.', options:['אם שמעו מקדימה, אפשר כבר להתחיל.','את רוצה לבדוק אם שמעו גם מאחורה. מי תוכל לעמוד שם ולספר לנו?','לחלק מהקבוצה תמיד קשה לשמוע.'], answer:1, why:'התגובה מתייחסת לבדיקה שכבר עשתה ומציעה צעד שמתאים למה שחסר.'},
    {line:'הלשוניות שלי החזיקו את הגשר, אבל בקצה אחד הוא עדיין מתנדנד.', options:['נבנה אותו מחדש מהר יותר.','אם הוא עומד, לא צריך לבדוק.','המרכז מחזיק והקצה מתנדנד. תרצי שנבדוק יחד את הקצה?'], answer:2, why:'התגובה משקפת מה עבד ומה עדיין מפריע, במקום למחוק את העבודה.'},
    {line:'שתיהן רוצות להשתתף, ואחת עדיין לא הספיקה לדבר.', options:['עוד לא שמענו מה חשוב לה. נשאיר לה זמן לפני שנבחר?','מי שדיברה ראשונה כבר הציעה פתרון, נבחר בו.','יש הרבה דעות. עדיף שנפסיק לדבר.'], answer:0, why:'התגובה מפנה מקום לקול שחסר לפני שמחליטות.'}
  ];
  const reply=$('mystery-reply'), replyLine=$('mystery-reply-line'), replyOptions=$('mystery-reply-options'), replyStatus=$('mystery-reply-status');
  function clearReply() {
    reply.hidden=true; reply.open=false; replyLine.textContent=''; replyOptions.replaceChildren(); replyStatus.textContent='';
  }
  function offerReply(index) {
    if(!reply.hidden) return;
    const item=replyDeck[index];
    replyLine.textContent=item.line;
    replyOptions.replaceChildren(...item.options.map((text,i)=>{
      const choice=Object.assign(document.createElement('button'),{type:'button',textContent:text,className:'button outline'});
      choice.addEventListener('click',()=>{replyStatus.textContent=i===item.answer?item.why:'נסו תגובה שמזכירה משהו שהדמות אמרה ואז נותנת לה זמן לענות.';});
      return choice;
    }));
    reply.hidden=false;
  }
  const pairDeck = [
    {task:'מצאו את הסימון שנשאר על מפת המחנה.', clues:['הצורה היתה משולש.','הצבע היה כחול.'], options:['עיגול כחול','משולש כחול','משולש צהוב','עיגול צהוב'], answer:1},
    {task:'מצאו את האות שהתאים לכניסה לבמה.', clues:['נשמעו שתי נקישות בדיוק.','הנקישות נשמעו מלפנים.'], options:['נקישה אחת מלפנים','שתי נקישות מאחור','שתי נקישות מלפנים','נקישה אחת מאחור'], answer:2},
    {task:'מצאו איזה חלק היה צריך לחזק בדגם.', clues:['החלק היה בפינה.','החלק היה ארוך.'], options:['חלק ארוך בפינה','חלק קצר במרכז','חלק ארוך במרכז','חלק קצר בפינה'], answer:0},
    {task:'מצאו איזו פגישה מתאימה לשתי הדמויות.', clues:['אחת יכולה להגיע רק אחרי ההפסקה.','השנייה צריכה מקום שקט.'], options:['בספרייה לפני ההפסקה','בחצר אחרי ההפסקה','בחצר לפני ההפסקה','בספרייה אחרי ההפסקה'], answer:3}
  ];
  const pair=$('mystery-pair'), pairTask=$('pair-task'), pairNext=$('pair-next'), pairClue=$('pair-clue'), pairOptions=$('pair-options'), pairStatus=$('pair-status');
  let pairStage=0;
  function clearPair() {
    pairStage=0; pair.hidden=true; pair.open=false; pairTask.textContent=''; pairClue.textContent=''; pairClue.hidden=true;
    pairOptions.replaceChildren(); pairOptions.hidden=true; pairStatus.textContent='';
    pairNext.hidden=false; pairNext.textContent='לקוראת הראשונה: הצגת רמז';
  }
  function offerPair(index) { if(pair.hidden) {pairTask.textContent=pairDeck[index].task; pair.hidden=false;} }
  pairNext.addEventListener('click',()=>{
    const item=pairDeck[fictionIndex];
    if(pairStage<2) {
      pairClue.textContent=item.clues[pairStage]; pairClue.hidden=false; pairStage++;
      pairNext.textContent=pairStage===1?'להעביר לשנייה ולהחליף רמז':'להסתיר את הרמז ולבחור יחד';
      pairClue.focus(); return;
    }
    pairClue.textContent=''; pairClue.hidden=true; pairNext.hidden=true;
    pairOptions.replaceChildren(...item.options.map((text,i)=>{
      const choice=Object.assign(document.createElement('button'),{type:'button',textContent:text,className:'button outline'});
      choice.setAttribute('aria-pressed','false');
      choice.addEventListener('click',()=>{
        for(const option of pairOptions.children){
          option.setAttribute('aria-pressed',String(option===choice)); option.classList.toggle('outline',option!==choice);
        }
        pairStatus.textContent=i===item.answer?`נכון: ${text}. האפשרות הזאת מתאימה לשני הרמזים.`:'עוד לא. מה אמרה כל קוראת? חפשו אפשרות שמתאימה לשני הרמזים.';
      });
      return choice;
    }));
    pairOptions.hidden=false; pairOptions.firstElementChild.focus();
  });
  const kitDeck = [
    {task:'שתי קבוצות מגיעות למחנה. בחרו פריט שמציג את הדרך ועוד פריט שעוזר להיראות בחושך.', needs:['הצגת הדרך','אור בחושך'], items:[['מפה מתקפלת',0],['פנס קטן',1],['שמיכה',-1],['שלטי חצים',0],['פנס ראש',1]]},
    {task:'הצוות מכין הצגה. בחרו פריט שנותן סימן קולי ועוד פריט שעוזר לזכור את סדר הכניסה.', needs:['סימן קולי','זכירת סדר הכניסה'], items:[['רשימת כניסות',1],['תוף קטן',0],['כרית',-1],['כרטיסי סדר ממוספרים',1],['פעמון',0]]},
    {task:'בונות גשר מקרטון. בחרו פריט לחיבור החלקים ועוד פריט למדידת האורך.', needs:['חיבור החלקים','מדידת האורך'], items:[['סרגל',1],['לשוניות קרטון לחריצים',0],['בד צבעוני',-1],['סרט מדידה',1],['אטבים',0]]},
    {task:'שתי דמויות רוצות לדבר. בחרו פריט שיעזור לחלק את זמן הדיבור ועוד פריט לתעד את ההסכמה שלהן.', needs:['חלוקת זמן דיבור','תיעוד ההסכמה'], items:[['שעון חול',0],['דף ועט',1],['קערת חטיפים',-1],['טיימר',0],['לוח מחיק וטוש',1]]}
  ];
  const kit=$('mystery-kit'), kitTask=$('kit-task'), kitOptions=$('kit-options'), kitStatus=$('kit-status'), kitCheck=$('kit-check');
  let picked=new Set();
  function clearKit() {
    picked=new Set(); kit.hidden=true; kit.open=false; kitTask.textContent=''; kitOptions.replaceChildren(); kitStatus.textContent=''; kitCheck.disabled=true;
  }
  function offerKit(index) {
    if(!kit.hidden) return;
    const item=kitDeck[index]; kitTask.textContent=item.task;
    kitOptions.replaceChildren(...item.items.map(([text],i)=>{
      const option=Object.assign(document.createElement('button'),{type:'button',textContent:text,className:'button outline'});
      option.setAttribute('aria-pressed','false');
      option.addEventListener('click',()=>{
        if(picked.has(i)) picked.delete(i);
        else if(picked.size<2) picked.add(i);
        else {kitStatus.textContent='כבר בחרתן שני פריטים. בטלו בחירה כדי להחליף פריט.';return;}
        option.setAttribute('aria-pressed',String(picked.has(i))); option.classList.toggle('outline',!picked.has(i));
        kitCheck.disabled=picked.size!==2; kitStatus.textContent='';
      });
      return option;
    }));
    kit.hidden=false;
  }
  kitCheck.addEventListener('click',()=>{
    if(picked.size!==2) return;
    const {items,needs}=kitDeck[fictionIndex];
    const uses=new Set([...picked].map(i=>items[i][1]));
    const missing=needs.filter((_,i)=>!uses.has(i));
    kitStatus.textContent=missing.length?`עוד חסר: ${missing.join(' וגם ')}. אפשר להחליף פריט.`:'שני הצרכים מכוסים. ספרו בקול למה כדאי לקחת את שני הפריטים שבחרתן.';
  });
  const extraButton = $('mystery-fiction-second'), extraNote = $('mystery-second-clue');
  const clearExtra = () => { extraButton.hidden = false; extraNote.hidden = true; extraNote.textContent = ''; };
  extraButton.addEventListener('click', () => {
    if (fictionIndex < 0) return;
    extraNote.textContent = `הרמז של הקוראת השנייה: ${extraClues[fictionIndex]}`;
    extraButton.hidden = true; extraNote.hidden = false; extraNote.focus();
  });
  let fictionIndex = -1;
  let secret = '';
  function nextFiction() {
    fictionIndex = (fictionIndex+1)%fictionDeck.length;
    const puzzle = fictionDeck[fictionIndex];
    $('mystery-fiction-clue').textContent = puzzle.clue;
    clearExtra(); clearReply(); clearPair(); clearKit();
    $('mystery-fiction-status').textContent = '';
    const options = $('mystery-fiction-options');
    options.replaceChildren(...puzzle.choices.map((choice,i) => {
      const button = Object.assign(document.createElement('button'),{type:'button',textContent:choice,className:'button outline'});
      button.addEventListener('click', () => {
        $('mystery-fiction-status').textContent = i === puzzle.answer ? `נכון. ${puzzle.why}` : 'עוד לא. איזה פרט ברמז עוזר לבחור דמות אחרת?';
        if(i===puzzle.answer) {offerReply(fictionIndex); offerPair(fictionIndex); offerKit(fictionIndex);}
      });
      return button;
    }));
    $('mystery-fiction-heading').focus();
  }
  $('mystery-fiction-open').addEventListener('click', () => {
    secret = answer.value = '';
    $('mystery-private').hidden = $('mystery-fiction-open').hidden = true;
    fiction.hidden = false; nextFiction();
  });
  $('mystery-fiction-next').addEventListener('click',nextFiction);
  const reset = () => {
    secret = answer.value = $('mystery-clue').textContent = '';
    $('mystery-private').hidden = false;
    $('mystery-fiction-open').hidden = false;
    fiction.hidden = true; clearExtra(); clearReply(); clearPair(); clearKit(); $('mystery-fiction-clue').textContent = ''; $('mystery-fiction-options').replaceChildren(); $('mystery-fiction-status').textContent = '';
    $('mystery-handoff').hidden = $('mystery-guess').hidden = true;
    $('mystery-hide').disabled = true;
    $('mystery-close').textContent = 'דילוג וחזרה לקלף';
  };
  $('mystery-open').addEventListener('click', () => { reset(); dialog.showModal(); });
  answer.addEventListener('input', () => { $('mystery-hide').disabled = !answer.value.trim(); });
  $('mystery-hide').addEventListener('click', () => {
    if (!answer.value.trim()) return;
    secret = answer.value.trim(); answer.value = '';
    $('mystery-private').hidden = $('mystery-fiction-open').hidden = true;
    $('mystery-handoff').hidden = false;
    $('mystery-read').focus();
  });
  $('mystery-read').addEventListener('click', () => {
    $('mystery-clue').textContent = secret;
    secret = '';
    $('mystery-handoff').hidden = true; $('mystery-guess').hidden = false;
    $('mystery-close').textContent = 'חזרה לקלף'; $('mystery-close').focus();
  });
  dialog.addEventListener('close', reset);
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); reset(); });
}

function setupTrivia(isDemo) {
  const dialog = $('trivia-dialog');
  const next = $('next');
  let interval, deadline, navigating = false;
  function leave() {
    if (navigating) return;
    clearInterval(interval);
    dialog.close();
    if (isDemo()) return;
    navigating = true;
    const go = () => location.assign(next.href);
    if (noMotion()) return go();
    try { $('station-tunnel').hidden = false; setTimeout(go, 330); }
    catch { go(); }
  }
  window.addEventListener('pageshow', () => { navigating = false; $('station-tunnel').hidden = true; });
  dialog.addEventListener('close', () => clearInterval(interval));
  $('trivia-skip').addEventListener('click', leave);
  next.addEventListener('click', event => {
    if (isDemo()) event.preventDefault();
    if ((!isDemo() && event.defaultPrevented) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    if (navigating || dialog.open) { event.preventDefault(); return; }
    try {
      const [question, answers, correct] = triviaBank[Math.floor(Math.random() * triviaBank.length)];
      $('trivia-question').textContent = question;
      $('trivia-feedback').textContent = '';
      $('trivia-skip').textContent = isDemo() ? 'סגירת תצוגת מעבר' : 'דילוג וחזרה למפת המרוץ';
      const options = $('trivia-options');
      options.replaceChildren(...answers.map((label, index) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'button outline'; button.textContent = label;
        button.addEventListener('click', () => {
          $('trivia-feedback').textContent = index === correct ? 'נכון! הקשבה טובה מתחילה בצעד קטן.' : `התשובה היא: ${answers[correct]}.`;
          [...options.children].forEach(option => { option.disabled = true; });
          $('trivia-skip').textContent = isDemo() ? 'סגירת תצוגת מעבר' : 'חזרה למפת המרוץ';
          $('trivia-skip').focus();
        });
        return button;
      }));
      $('trivia-time').textContent = '10'; dialog.showModal();
      event.preventDefault();
      deadline = performance.now() + 10_000;
      interval = setInterval(() => {
        const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        $('trivia-time').textContent = String(left);
        if (!left) leave();
      }, 200);
    } catch { if (isDemo()) event.preventDefault(); }
  });
  next.addEventListener('auxclick', event => { if (isDemo()) event.preventDefault(); });
}

export function setupExtras(isDemo, solo = false) {
  const updateTeam = () => {
    const greeting = $('team-greeting');
    const name = solo ? '' : raceName();
    const text = name ? `צוות ${name}, ניצי מחכה לכן במעגל!` : 'ניצי פה איתכן. מוכנות לגלות משהו חדש?';
    if (greeting.textContent !== text) greeting.textContent = text;
    const raw = name && name === local('nitzanim_v1_hub_registered_team') && local('nitzanim_v1_start_time');
    const start = raw ? Number(raw) : NaN;
    const valid = Number.isFinite(start) && start > 0 && start < Date.now() + 1000;
    const allSaved = valid && window.RaceFreeEntry?.localCompletionCount?.() === 6;
    const finish = $('race-local-finish');
    $('race-clock').hidden = !valid || allSaved;
    if (finish.hidden === allSaved) {
      finish.hidden = !allSaved;
      $('race-local-finish-status').textContent = allSaved ? '6 מתוך 6 שמורות במכשיר. את הזמן לדירוג בדקו בחיבור לרשת:' : '';
    }
    if (!valid || allSaved) { $('race-elapsed').textContent = ''; return; }
    const seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const pad = n => String(n).padStart(2,'0');
    const elapsed = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
    if ($('race-elapsed').textContent !== elapsed) $('race-elapsed').textContent = elapsed;
  };
  updateTeam(); setInterval(updateTeam, 1000);
  for (const event of ['race:registration','race:station-complete','pageshow','storage']) window.addEventListener(event, updateTeam);
  const splash = $('station-splash');
  const closeSplash = () => { splash.hidden = true; };
  splash.addEventListener('click', closeSplash);
  try {
    if (!sessionStorage.getItem('nitzanim_v5_station05_seen')) {
      sessionStorage.setItem('nitzanim_v5_station05_seen', '1');
      if (!noMotion()) { splash.hidden = false; setTimeout(closeSplash, 1050); }
    }
  } catch { /* Never block entry. */ }
  reduced.addEventListener('change', () => { if (noMotion()) closeSplash(); });
  setupMystery(); setupTrivia(isDemo);
  $('bonus-open').addEventListener('click', () => $('bonus-dialog').showModal());
}
