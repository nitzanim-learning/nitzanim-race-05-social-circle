'use strict';

// Practice is entirely on this screen: no storage, requests, timer, or score.
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-practice-answer], button[data-practice-skip]');
  const card = button?.closest('details[data-station-practice]');
  if (!card) return;
  const feedback = card.querySelector('[data-practice-feedback]');
  const choices = card.querySelectorAll('button[data-practice-answer]');
  if (button.hasAttribute('data-practice-skip')) {
    for (const option of choices) option.setAttribute('aria-pressed', 'false');
    if (feedback) feedback.textContent = '';
    card.open = false;
    card.querySelector('summary').focus();
    return;
  }
  for (const option of choices) option.setAttribute('aria-pressed', String(option === button));
  feedback.textContent = button.dataset.practiceAnswer === 'true'
    ? 'נכון. הסבירו לקבוצה למה.'
    : 'עוד ניסיון? חזרו לרמזים ובדקו את הבחירה.';
});

(() => {
  const card=document.getElementById('practice-revoice');
  if(!card) return;
  const practice=card.closest('[data-station-practice]'), next=card.querySelector('#revoice-check');
  const first=card.querySelector('#revoice-response'), second=card.querySelector('#revoice-confirmation');
  const group=[...card.querySelectorAll('[data-revoice]')], checks=[...card.querySelectorAll('[data-revoice-check]')];
  const select=(buttons,chosen)=>buttons.forEach(button=>button.setAttribute('aria-pressed',String(button===chosen)));
  function reset() { select(group,null); select(checks,null); next.hidden=true; first.textContent=''; second.textContent=''; }
  function close() { card.open=false; reset(); }
  group.forEach(button=>button.addEventListener('click',()=>{
    select(group,button); select(checks,null); second.textContent='';
    next.hidden=button.dataset.revoice!=='faithful';
    first.textContent=next.hidden?'הדמות ביקשה לעזור. נסו להחזיר גם את זה וגם את ההעדפה לא להציג.':'נכון, שמרתן גם את הרצון לעזור וגם את הבחירה לא להציג.';
  }));
  checks.forEach(button=>button.addEventListener('click',()=>{
    select(checks,button);
    second.textContent=button.dataset.revoiceCheck==='ask'?'נכון. השאלה משאירה לדוברת מקום לאשר, לתקן או לא לענות.':'זו החלטה עבורה. נסו שאלה שמאפשרת לה לומר אם הבנתן נכון.';
  }));
  card.addEventListener('toggle',()=>{if(!card.open) reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open) close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const puzzle=document.getElementById('practice-split-clues');
  if(!puzzle) return;
  const practice=puzzle.closest('[data-station-practice]');
  const clues=[...puzzle.querySelectorAll('[data-split-clue]')];
  const options=[...puzzle.querySelectorAll('[data-split-envelope]')];
  const answers=puzzle.querySelector('#split-clue-answers');
  const progress=puzzle.querySelector('#split-clue-progress');
  const feedback=puzzle.querySelector('#split-clue-feedback');
  const seen=new Set();
  const start='פתחו את שני כרטיסי הרמזים, אחד בכל פעם.';
  const replies={
    'striped-square':'במעטפה הזאת יש פסים וריבוע. שני הפרטים לא מתאימים לרמזים.',
    'plain-square':'נכון שהיא חלקה. אבל בכרטיס ב׳ כתוב עיגול, לא ריבוע.',
    'striped-circle':'נכון שיש עיגול. אבל בכרטיס א׳ כתוב שהמעטפה חלקה, בלי פסים.',
    'plain-circle':'מצאתן: חלקה לפי כרטיס א׳, ועיגול לפי כרטיס ב׳.'
  };
  function reset() {
    seen.clear();
    for(const clue of clues) clue.open=false;
    for(const option of options) option.setAttribute('aria-pressed','false');
    answers.hidden=true; progress.textContent=start; feedback.textContent='';
  }
  clues.forEach(clue=>clue.addEventListener('toggle',()=>{
    if(!clue.open || !puzzle.open || !practice.open) return;
    for(const other of clues) if(other!==clue) other.open=false;
    seen.add(clue);
    answers.hidden=seen.size!==clues.length;
    progress.textContent=answers.hidden?'רמז אחד נקרא. סגרו את הכרטיס, והעבירו את המסך לרמז השני.':'שני הרמזים נקראו. אפשר לחזור לכל כרטיס לפני הבחירה.';
  }));
  options.forEach(option=>option.addEventListener('click',()=>{
    for(const button of options) button.setAttribute('aria-pressed',String(button===option));
    feedback.textContent=replies[option.dataset.splitEnvelope];
  }));
  puzzle.addEventListener('toggle',()=>{if(!puzzle.open) reset();});
  const close=()=>{puzzle.open=false; reset();};
  practice.addEventListener('toggle',()=>{if(!practice.open) close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const puzzle=document.getElementById('practice-clarify');
  if(!puzzle) return;
  const practice=puzzle.closest('[data-station-practice]');
  const questions=[...puzzle.querySelectorAll('[data-clarify]')];
  const plans=[...puzzle.querySelectorAll('[data-clarify-plan]')];
  const plansBox=puzzle.querySelector('#practice-clarify-plans');
  const reply=puzzle.querySelector('#practice-clarify-reply');
  const result=puzzle.querySelector('#practice-clarify-result');
  const facts={board:puzzle.querySelector('#practice-clarify-board'),break:puzzle.querySelector('#practice-clarify-break')};
  const known=new Set();
  const values={board:'לוח הספרייה',break:'הפסקת האוכל'};
  const responses={board:'התכוונתי ללוח הספרייה.',break:'התכוונתי להפסקת האוכל.',assume:'זה ניחוש. שאלו לאיזה לוח התכוונה.',color:'הצבע לא עוזר לדעת איפה או מתי לתלות.'};
  const outcomes={entrance:'הזמן מתאים, אבל הדמות אמרה לוח הספרייה.',morning:'הלוח מתאים, אבל הדמות אמרה אחרי הפסקת האוכל.',match:'נכון. התוכנית מתאימה גם ללוח וגם להפסקה שעליהם שאלתן.'};
  function reset() {
    known.clear();
    for(const fact of Object.values(facts)) fact.textContent='עוד לא ידוע';
    for(const plan of plans) plan.setAttribute('aria-pressed','false');
    plansBox.hidden=true; reply.textContent=''; result.textContent='';
  }
  questions.forEach(question=>question.addEventListener('click',()=>{
    const key=question.dataset.clarify;
    reply.textContent=responses[key];
    if(!Object.hasOwn(facts,key)) return;
    known.add(key); facts[key].textContent=values[key];
    plansBox.hidden=known.size!==2;
  }));
  plans.forEach(plan=>plan.addEventListener('click',()=>{
    for(const button of plans) button.setAttribute('aria-pressed',String(button===plan));
    result.textContent=outcomes[plan.dataset.clarifyPlan];
  }));
  const close=()=>{puzzle.open=false;reset();};
  puzzle.addEventListener('toggle',()=>{if(!puzzle.open) reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open) close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const puzzle=document.getElementById('practice-support');
  if (!puzzle) return;
  const practice=puzzle.closest('[data-station-practice]');
  const first=[...puzzle.querySelectorAll('[data-support-first]')];
  const second=[...puzzle.querySelectorAll('[data-support-next]')];
  const phase=puzzle.querySelector('#practice-support-next');
  const reply=puzzle.querySelector('#practice-support-first');
  const result=puzzle.querySelector('#practice-support-result');
  const replies={fix:'הצעת פתרון, אבל היא ביקשה קודם לספר.',listen:'נתת לה מקום לספר, כמו שביקשה.',dismiss:'המשפט לא נותן מקום לאכזבה שלה או למה שרצתה לספר.'};
  const outcomes={delay:'כבר הקשבת. עכשיו היא ביקשה לחשוב יחד.',take:'זה פתרון במקומה. היא ביקשה שתחשבו יחד.',together:'הקשבת קודם. כשהיא ביקשה עזרה, הצעת לחשוב יחד בלי להחליט בשבילה.'};
  const mark=(group,selected)=>group.forEach(button=>button.setAttribute('aria-pressed',String(button===selected)));
  const revealFeedback=node=>{
    const map=document.querySelector('body > .race-return-map');
    const trigger=node.getBoundingClientRect().bottom-(map?.getBoundingClientRect().top??innerHeight)+8;
    if(trigger>0) window.scrollBy({top:trigger,behavior:'instant'});
  };
  const resetSecond=()=>{result.textContent='';mark(second,null);};
  const reset=()=>{reply.textContent='';phase.hidden=true;mark(first,null);resetSecond();};
  const close=()=>{puzzle.open=false;reset();};
  first.forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.supportFirst;
    mark(first,button);reply.textContent=replies[key];
    if(key!=='listen')resetSecond();
    phase.hidden=key!=='listen';revealFeedback(reply);
  }));
  second.forEach(button=>button.addEventListener('click',()=>{
    mark(second,button);result.textContent=outcomes[button.dataset.supportNext];revealFeedback(result);
  }));
  puzzle.addEventListener('toggle',()=>{if(!puzzle.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const puzzle=document.getElementById('practice-turns');
  if(!puzzle)return;
  const practice=puzzle.closest('[data-station-practice]');
  const now=[...puzzle.querySelectorAll('[data-turns-now]')], end=[...puzzle.querySelectorAll('[data-turns-end]')];
  const first=puzzle.querySelector('#turns-now-note'), last=puzzle.querySelector('#turns-end-note');
  const later=puzzle.querySelector('#turns-later'), ready=puzzle.querySelector('#turns-ready');
  const phase=puzzle.querySelector('#turns-return');
  const reasons={insist:'נועה ביקשה עוד זמן. אין צורך שתענה עכשיו.',ready:'עדן מקבלת תור עכשיו, ונועה מקבלת הזדמנות נוספת כפי שביקשה.',forget:'שמעתן את עדן, אבל נועה ביקשה שתזמינו אותה שוב לפני שסוגרות.'};
  const replies={force:'הזמנה נוספת היא אפשרות, לא חובה לענות.',leave:'כיבדתן את הבקשה של נועה לחזור אליה וגם את הבחירה שלה לוותר.'};
  const laterText=later.textContent,readyText=ready.textContent;
  const mark=(group,active)=>group.forEach(button=>button.setAttribute('aria-pressed',String(active===button)));
  const showText=node=>{
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const move=node.getBoundingClientRect().bottom-top+8;
    if(move>0)window.scrollBy({top:move,behavior:'instant'});
  };
  const resetEnd=()=>{last.textContent='';mark(end,null);};
  const reset=()=>{first.textContent='';later.textContent=laterText;ready.textContent=readyText;mark(now,null);phase.hidden=true;resetEnd();};
  const close=()=>{puzzle.open=false;reset();};
  now.forEach(button=>button.addEventListener('click',()=>{
    const value=button.dataset.turnsNow;mark(now,button);resetEnd();
    first.textContent=reasons[value];phase.hidden=value!=='ready';
    ready.textContent=value==='insist'?readyText:'הציעה שם';
    later.textContent=value==='ready'?'קיבלה הזמנה בסוף':laterText;
    showText(first);
  }));
  end.forEach(button=>button.addEventListener('click',()=>{
    const value=button.dataset.turnsEnd;mark(end,button);last.textContent=replies[value];
    later.textContent=value==='leave'?'בחרה לוותר':'קיבלה הזמנה בסוף';showText(last);
  }));
  puzzle.addEventListener('toggle',()=>{if(!puzzle.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const picker=document.getElementById('practice-picker');
  if(!picker)return;
  const practice=picker.closest('[data-station-practice]');
  const select=picker.querySelector('#practice-picker-select');
  const open=picker.querySelector('#practice-picker-open');
  const target=()=>Array.from(practice.querySelectorAll(':scope > .race-practice-body > details')).find(details=>details.id===select.value);
  const sync=()=>{open.disabled=!target();};
  const reset=()=>{select.value='';sync();};
  select.addEventListener('change',sync);
  open.addEventListener('click',()=>{
    const details=target();
    if(!details || !practice.open)return;
    details.open=true;
    const summary=details.querySelector(':scope > summary');
    if(!summary)return;
    summary.focus({preventScroll:true});
    summary.scrollIntoView({block:'center',behavior:'instant'});
  });
  practice.addEventListener('toggle',()=>{if(!practice.open)reset();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',reset);
  picker.hidden=false;reset();
})();

(() => {
  const panel=document.getElementById('practice-repair');
  if(!panel)return;
  const practice=panel.closest('[data-station-practice]');
  const groups=['ack','turn'].map(part=>[...panel.querySelectorAll(`[data-repair-${part}]`)]);
  const feedback=panel.querySelector('#repair-feedback'), line=panel.querySelector('#repair-line'), preview=panel.querySelector('#repair-preview');
  const active=[null,null];
  const ackText={own:'מאיה אומרת בפירוש שהיא קטעה את שירה.',explain:'מאיה מסבירה מה רצתה, אבל עוד לא אומרת שהיא קטעה את שירה.'};
  const turnText={offer:'שירה יכולה להמשיך או לוותר. היא לא חייבת לענות.',demand:'המשפט דורש משירה לדבר. אפשר להחזיר לה את התור בלי לחייב אותה.'};
  function reset(){
    active.fill(null);groups.flat().forEach(button=>button.setAttribute('aria-pressed','false'));
    line.textContent='';feedback.textContent='';preview.hidden=true;
  }
  groups.forEach((buttons,slot)=>buttons.forEach(button=>button.addEventListener('click',()=>{
    active[slot]=button;buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    const [ack,turn]=active;
    preview.hidden=!ack||!turn;
    line.textContent=ack&&turn?`${ack.textContent.trim()} ${turn.textContent.trim()}`:'';
    const response=[ack&&ackText[ack.dataset.repairAck],turn&&turnText[turn.dataset.repairTurn]].filter(Boolean).join(' ');
    feedback.textContent=response+(!ack?' בחרו גם מה מאיה אומרת על מה שקרה.':!turn?' בחרו גם מה מאיה מציעה עכשיו.':'');
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const move=feedback.getBoundingClientRect().bottom-top+8;
    if(move>0)window.scrollBy({top:move,behavior:'instant'});
  })));
  const close=()=>{panel.open=false;reset();};
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const panel=document.getElementById('practice-group-plan');
  if(!panel)return;
  const practice=panel.closest('[data-station-practice]');
  const ask=[...panel.querySelectorAll('[data-group-ask]')], choices=[...panel.querySelectorAll('[data-group-choice]')];
  const askNote=panel.querySelector('#group-plan-ask-note'), next=panel.querySelector('#group-plan-next'), result=panel.querySelector('#group-plan-choice-note');
  const plans={middle:'רואים את השלט, אבל הוא עדיין מפריע למעבר.',hide:'המעבר פנוי, אבל קשה לראות את השלט מאחורי הדלת.',wall:'השלט גלוי והמעבר נשאר פנוי. זו הצעה, עוד לא החלטה. שאלו את כולן: איך זה נשמע? נשאר משהו שלא הבאנו בחשבון?'};
  const select=(buttons,picked)=>buttons.forEach(button=>button.setAttribute('aria-pressed',String(button===picked)));
  const keepVisible=note=>{
    const limit=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const gap=note.getBoundingClientRect().bottom-limit+8;
    if(gap>0)window.scrollBy({top:gap,behavior:'instant'});
  };
  const resetChoices=()=>{select(choices,null);result.textContent='';};
  const reset=()=>{select(ask,null);askNote.textContent='';next.hidden=true;resetChoices();};
  ask.forEach(button=>button.addEventListener('click',()=>{
    if(button.getAttribute('aria-pressed')==='true')return;
    select(ask,button);resetChoices();
    const invite=button.dataset.groupAsk==='invite';
    next.hidden=!invite;
    askNote.textContent=invite?'ליה: כדאי שיראו את השלט, אבל חשוב להשאיר את המעבר פנוי.':'שתיים אמרו שהן בעד. זה לא אומר מה ליה חושבת.';
    keepVisible(askNote);
  }));
  choices.forEach(button=>button.addEventListener('click',()=>{
    select(choices,button);result.textContent=plans[button.dataset.groupChoice];keepVisible(result);
  }));
  const close=()=>{panel.open=false;reset();};
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const panel=document.getElementById('practice-evidence');
  if(!panel)return;
  const practice=panel.closest('[data-station-practice]');
  const cards=[...panel.querySelectorAll('[data-evidence-card]')];
  const check=panel.querySelector('#evidence-check'), count=panel.querySelector('#evidence-count'), feedback=panel.querySelector('#evidence-feedback');
  const buttons=card=>[...card.querySelectorAll('[data-evidence-answer]')];
  const choice=card=>buttons(card).find(button=>button.getAttribute('aria-pressed')==='true');
  const select=(card,which)=>buttons(card).forEach(button=>button.setAttribute('aria-pressed',String(button===which)));
  function clearResult(){
    feedback.textContent='';
    cards.forEach(card=>{
      const result=card.querySelector('.evidence-card-result');result.hidden=true;result.textContent='';
    });
  }
  function update(){
    const n=cards.filter(choice).length;
    check.disabled=n!==cards.length;count.textContent=`${n} מתוך ${cards.length}`;
  }
  const reset=()=>{cards.forEach(card=>select(card,null));clearResult();update();};
  cards.forEach(card=>buttons(card).forEach(button=>button.addEventListener('click',()=>{
    if(choice(card)===button)return;
    select(card,button);clearResult();update();
  })));
  check.addEventListener('click',()=>{
    if(check.disabled)return;
    let matches=0;
    cards.forEach(card=>{
      const seen=card.dataset.evidenceCard==='seen', correct=choice(card).dataset.evidenceAnswer===card.dataset.evidenceCard;
      const result=card.querySelector('.evidence-card-result');
      matches+=Number(correct);result.hidden=false;
      result.textContent=`${correct?'מתאים.':'כדאי לשנות.'} ${seen?'זה מה שקרה לפי הסיפור.':'הסיפור לא אומר מה רוני חשבה או רצתה.'}`;
    });
    feedback.textContent=matches===cards.length?'שני ההסברים אפשריים, אבל אין לנו תשובה. אפשר לומר: הדף עבר ליד החלון. עוד לא ידוע למה.':`${matches} מתוך ${cards.length} מתאימים. ראינו לאן הדף עבר, אבל הסיפור לא אומר למה.`;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const gap=feedback.getBoundingClientRect().bottom-top+8;
    if(gap>0)window.scrollBy({top:gap,behavior:'instant'});
  });
  const close=()=>{panel.open=false;reset();};
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const panel=document.getElementById('practice-permission');
  if(!panel)return;
  const practice=panel.closest('[data-station-practice]');
  const groups=['audience','detail'].map(key=>[...panel.querySelectorAll(`[data-permission-${key}]`)]);
  const preview=panel.querySelector('.permission-preview'), message=panel.querySelector('#permission-message'), note=panel.querySelector('#permission-note');
  const chosen=[null,null];
  function render(){
    const [who,what]=chosen;
    preview.hidden=!who||!what;
    if(!who||!what){message.textContent='';note.textContent='';return;}
    const own=who==='class', noName=what==='idea';
    message.textContent=noName?'יש הצעה להכין שלט עם ציור של כוכב.':'דנה הציעה להכין שלט עם ציור של כוכב.';
    if(own&&noName)note.textContent='זה מתאים למה שדנה ביקשה: לספר לכיתה שלנו על הרעיון, בלי לציין שם.';
    else if(own)note.textContent='זו הכיתה שדנה בחרה, אבל היא ביקשה שלא יזכירו את שמה. השאירו רק את הרעיון.';
    else if(noName)note.textContent='לא הזכרתן שם, אבל דנה הסכימה לספר רק לכיתה שלה. שאלו אותה לפני שמשתפות כיתה אחרת.';
    else note.textContent='גם הכיתה וגם השם לא נכללו במה שדנה הסכימה לו. בלי תשובה חדשה, לא משתפים כך.';
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const gap=note.getBoundingClientRect().bottom-top+8;
    if(gap>0)window.scrollBy({top:gap,behavior:'instant'});
  }
  const reset=()=>{chosen.fill(null);groups.flat().forEach(button=>button.setAttribute('aria-pressed','false'));render();};
  groups.forEach((buttons,i)=>buttons.forEach(button=>button.addEventListener('click',()=>{
    buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    chosen[i]=i===0?button.dataset.permissionAudience:button.dataset.permissionDetail;
    render();
  })));
  const close=()=>{panel.open=false;reset();};
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  practice.addEventListener('toggle',()=>{if(!practice.open)close();});
  practice.querySelector('[data-practice-skip]').addEventListener('click',close);
})();

(() => {
  const panel=document.getElementById('coding-handoff');
  if(!panel)return;
  const buttons=[...panel.querySelectorAll('[data-handoff]')];
  const tip=panel.querySelector('#coding-handoff-tip');
  const examples={
    start:'נסו לומר: ״אחת מקלידה ואחת עוקבת ושואלת. אחרי הבדיקה הראשונה נתחלף.״',
    stuck:'נסו לומר: ״מה חשבנו שיקרה, ומה קרה בפועל? נבדוק שינוי אחד בכל פעם.״',
    two:'נסו לומר: ״כל אחת תסביר מה הרעיון שלה בודק. ננסה את שניהם על אותה דוגמה.״'
  };
  function reset(){
    buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
    tip.textContent='';
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    tip.textContent=examples[button.dataset.handoff];
    const mapTop=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=tip.getBoundingClientRect().bottom-mapTop+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.getElementById('back-to-round')?.addEventListener('click',()=>{panel.open=false;reset();});
})();

(() => {
  const panel=document.getElementById('team-voice-modes');
  if(!panel)return;
  const buttons=[...panel.querySelectorAll('[data-voice-mode]')];
  const tip=panel.querySelector('#team-voice-tip');
  const tips={
    say:'אפשר להגיד משפט אחד. מישהי מהצוות תחזור עליו בקצרה ותבדוק ששמעה נכון.',
    point:'אפשר להצביע על אפשרות במסך, או על חלק מהדף. שאלו אם הבנתן למה התכוונה.',
    paper:'אפשר לכתוב מילה או לצייר סימן על דף ולהראות לצוות, בלי שם ובלי פרטים אישיים.',
    pass:'זה בסדר לעבור עכשיו. המשיכו בלי לבקש הסבר. היא יכולה להצטרף כשתרצה.'
  };
  function reset(){
    tip.textContent='';buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    tip.textContent=tips[button.dataset.voiceMode];
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=tip.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('shared-criteria');
  if(!panel)return;
  const buttons=[...panel.querySelectorAll('[data-shared-criterion]')];
  const result=panel.querySelector('#shared-criteria-results'), note=panel.querySelector('#shared-criteria-note');
  const paper=panel.querySelector('#criterion-paper'), board=panel.querySelector('#criterion-board');
  const byCriterion={
    time:['לא מתאים: קיפול הדף לוקח שתי דקות.','מתאים: השלט מהלוח מוכן בתוך דקה.','תחת תנאי הזמן, רק הלוח מתאים.'],
    tools:['מתאים: הדף כבר על השולחן.','לא מתאים: הלוח נמצא בשולחן אחר.','תחת תנאי הציוד, רק הדף מתאים.']
  };
  function reset(){
    result.hidden=true;note.textContent='';
    buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    const [paperResult,boardResult,summary]=byCriterion[button.dataset.sharedCriterion];
    paper.textContent=paperResult;board.textContent=boardResult;note.textContent=summary;result.hidden=false;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('sign-check');
  if(!panel)return;
  const buttons=[...panel.querySelectorAll('[data-sign-question]')];
  const reply=panel.querySelector('#sign-check-reply'),revision=panel.querySelector('#sign-check-revision');
  function reset(){
    reply.textContent='';revision.hidden=true;
    buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    const action=button.dataset.signQuestion==='action';
    buttons.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    reply.textContent=action
      ? 'המבקרת: ״הייתי הולכת שמאלה. אני לא יודעת איפה להשאיר את המעטפה.״'
      : 'המבקרת: ״כן, השלט ברור.״ מהתשובה עדיין אי אפשר לדעת מה היא תעשה עם המעטפה.';
    revision.hidden=!action;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=(action?revision:reply).getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('feedback-pair');
  if(!panel)return;
  const details=[...panel.querySelectorAll('[data-feedback-detail]')];
  const next=[...panel.querySelectorAll('[data-feedback-next]')];
  const check=panel.querySelector('#feedback-pair-check'),note=panel.querySelector('#feedback-pair-note');
  let detail='',suggestion='';
  function mark(group,picked){group.forEach(button=>button.setAttribute('aria-pressed',String(button===picked)));}
  function update(){note.textContent='';check.disabled=!(detail&&suggestion);}
  function reset(){detail='';suggestion='';mark(details,null);mark(next,null);update();}
  details.forEach(button=>button.addEventListener('click',()=>{detail=button.dataset.feedbackDetail;mark(details,button);update();}));
  next.forEach(button=>button.addEventListener('click',()=>{suggestion=button.dataset.feedbackNext;mark(next,button);update();}));
  check.addEventListener('click',()=>{
    if(!detail||!suggestion)return;
    const nudges=[];
    if(detail==='general')nudges.push('״יפה״ יכול לעודד. נסו גם לתאר מה רואים בטיוטה.');
    if(suggestion==='general')nudges.push('״לשפר״ לא אומר מה לנסות. חפשו שינוי אחד שאפשר לבדוק.');
    note.textContent=nudges.length?nudges.join(' '):'אפשר להגיד: ״אני רואה שלוש פעילויות, בלי סימון לסדר. אולי נוסיף מספר ליד כל פעילות לפי הסדר?״ אפשר גם לעבור.';
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('handoff-check');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-handoff-answer]')];
  const note=panel.querySelector('#handoff-note');
  const replies={
    approve:'הצבע והמעטפה נשארו בהודעה. עדיין חסרים הכמות וסדר הפעולות.',
    count:'עכשיו הכמות ברורה. עוד לא אמרנו מתי להכניס את הכרטיסים.',
    both:'עכשיו שני הפרטים ברורים. המקבלת יכולה לסכם: ״שניים כחולים למעטפה אחרי שנסיים למספּר.״'
  };
  function reset(){choices.forEach(button=>button.setAttribute('aria-pressed','false'));note.textContent='';}
  choices.forEach(button=>button.addEventListener('click',()=>{
    choices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    note.textContent=replies[button.dataset.handoffAnswer];
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('notice-contribution');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-notice-action]')];
  const note=panel.querySelector('#notice-result');
  const replies={
    announce:'״כשהודעת איפה מתחילים, כולן ידעו לאן לגשת כדי לפתור את החידה הראשונה.״',
    check:'״כשהוספת את הרמז החסר, מי שפתרה את החידה קיבלה את כל המידע הדרוש.״'
  };
  function reset(){choices.forEach(button=>button.setAttribute('aria-pressed','false'));note.textContent='';}
  choices.forEach(button=>button.addEventListener('click',()=>{
    choices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    note.textContent=replies[button.dataset.noticeAction];
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('decision-recap');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-recap-kind]')];
  const check=panel.querySelector('#recap-check'),note=panel.querySelector('#recap-note');
  const picked=new Map();
  function reset(){picked.clear();choices.forEach(button=>button.setAttribute('aria-pressed','false'));check.disabled=true;note.textContent='';}
  choices.forEach(button=>button.addEventListener('click',()=>{
    const card=button.dataset.recapCard;
    choices.filter(choice=>choice.dataset.recapCard===card).forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    picked.set(card,button.dataset.recapKind);check.disabled=picked.size!==2;note.textContent='';
  }));
  check.addEventListener('click',()=>{
    if(picked.size!==2)return;
    const hints=[];
    if(picked.get('one')!=='decided')hints.push('חפשו על מה הצוות אמר שכבר הסכים.');
    if(picked.get('two')!=='open')hints.push('המדבקות הן רעיון. הצוות עוד לא החליט להוסיף אותן.');
    note.textContent=hints.length?hints.join(' '):'סיכום אפשרי: ״פותחות בחידת קלפים. את רעיון המדבקות נוכל לבדוק בפעם הבאה.״';
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.getElementById('back-to-round')?.addEventListener('click',()=>{panel.open=false;reset();});
})();

(() => {
  const panel=document.getElementById('shared-goal');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-shared-goal]')];
  const note=panel.querySelector('#shared-goal-note'),example=panel.querySelector('#shared-goal-example');
  const replies={
    drawing:'ציור הוא הדרך של ליה. בשביל מה ליה ומאיה מציעות להשאיר משהו?',
    lines:'שלוש שורות הן הדרך של מאיה. מה שתי ההצעות אמורות לאפשר?',
    start:'זו המטרה של שתיהן. ציור ושלוש שורות הן שתי דרכים להגיע אליה.'
  };
  function reset(){choices.forEach(button=>button.setAttribute('aria-pressed','false'));note.textContent='';example.hidden=true;}
  choices.forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.sharedGoal;
    choices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    note.textContent=replies[key];example.hidden=key!=='start';
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=(example.hidden?note:example).getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('decision-method');
  if(!panel)return;
  const scenes=[...panel.querySelectorAll('[data-method-scene]')],answers=[...panel.querySelectorAll('[data-method-answer]')];
  const context=panel.querySelector('#method-scene'),options=panel.querySelector('#method-options'),note=panel.querySelector('#method-note');
  const rounds={
    border:{scene:'פסים או נקודות למסגרת. הצוות אמר ששתי האפשרויות מתאימות באותה מידה.',draw:'אם שתי המסגרות מתאימות לכולן, הגרלה היא דרך אפשרית להחליט, אם הצוות מסכים להשתמש בה.',try:'אפשר להשוות שוב, אבל הצוות כבר אמר ששתי המסגרות מתאימות. אין כאן תנאי נוסף לבדוק.'},
    clue:{scene:'יש שתי גרסאות של אותו רמז. עוד לא בדקו אם אפשר לקרוא אותו מהקצה השני של החדר.',draw:'הגרלה בוחרת גרסה, אבל לא מגלה אם אפשר לקרוא אותה מרחוק.',try:'נסו לקרוא את שתי הגרסאות מאותו מרחק. אם אף אחת לא ברורה, הגדילו את הכיתוב או קרבו את הרמז ובדקו שוב.'}
  };
  let key='';
  function mark(items,picked){items.forEach(button=>button.setAttribute('aria-pressed',String(button===picked)));}
  function reset(){key='';mark(scenes,null);mark(answers,null);context.textContent='';options.hidden=true;note.textContent='';}
  scenes.forEach(button=>button.addEventListener('click',()=>{
    key=button.dataset.methodScene;mark(scenes,button);mark(answers,null);context.textContent=rounds[key].scene;options.hidden=false;note.textContent='';
  }));
  answers.forEach(button=>button.addEventListener('click',()=>{
    if(!key)return;
    mark(answers,button);note.textContent=rounds[key][button.dataset.methodAnswer];
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('clear-request');
  if(!panel)return;
  const starts=[...panel.querySelectorAll('[data-request-start]')],next=[...panel.querySelectorAll('[data-request-next]')];
  const reply=panel.querySelector('#request-reply'),follow=panel.querySelector('#request-continue'),result=panel.querySelector('#request-result');
  const replies={vague:'מאיה: ״מה צריך להזיז?״ התלונה לא אומרת מה לעשות.',clear:'מאיה: ״אני עוד משתמשת בצבעים. אפשר שהקופסה תישאר בהישג יד?״'};
  const outcomes={near:'הצעת מקום אחר. בדקו אם הוא משאיר למאיה את הצבעים בהישג יד ולליה מספיק מקום לגיליון.',later:'הצעת זמן אחר. בדקו אם ליה יכולה לחכות עד שמאיה תסיים.'};
  function mark(items,picked){items.forEach(button=>button.setAttribute('aria-pressed',String(button===picked)));}
  function clearFollow(){mark(next,null);follow.hidden=true;result.textContent='';}
  function reset(){mark(starts,null);reply.textContent='';clearFollow();}
  function keepVisible(element){
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=element.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }
  starts.forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.requestStart;
    mark(starts,button);clearFollow();reply.textContent=replies[key];follow.hidden=key!=='clear';
    keepVisible(follow.hidden?reply:follow);
  }));
  next.forEach(button=>button.addEventListener('click',()=>{
    if(follow.hidden)return;
    mark(next,button);result.textContent=outcomes[button.dataset.requestNext];keepVisible(result);
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('role-limit');
  if(!panel)return;
  const answers=[...panel.querySelectorAll('[data-limit-answer]')],follows=[...panel.querySelectorAll('[data-limit-follow]')];
  const why=panel.querySelector('#limit-why'),follow=panel.querySelector('#limit-follow'),note=panel.querySelector('#limit-note');
  const messages={no:'נועה ענתה בבירור. היא לא צריכה להסביר או להציע תפקיד אחר.',offer:'נועה אמרה לא להקראה. סידור הקלפים הוא הצעה, לא תנאי לקבלת התשובה שלה.'};
  let answer='';
  function mark(items,picked){items.forEach(button=>button.setAttribute('aria-pressed',String(button===picked)));}
  function reset(){answer='';mark(answers,null);mark(follows,null);why.textContent='';follow.hidden=true;note.textContent='';}
  function fit(el){
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=el.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }
  answers.forEach(button=>button.addEventListener('click',()=>{
    answer=button.dataset.limitAnswer;mark(answers,button);mark(follows,null);note.textContent='';why.textContent=messages[answer];follow.hidden=false;fit(follow);
  }));
  follows.forEach(button=>button.addEventListener('click',()=>{
    if(!answer)return;
    mark(follows,button);
    if(button.dataset.limitFollow==='pressure')note.textContent='הצוות יכול לקבל את ה״לא״ גם בלי לשאול למה. אפשר להמשיך ולברר מי רוצה להקריא.';
    else if(answer==='offer')note.textContent='אפשר לחפש מקריאה אחרת. אם סידור הקלפים עדיין נחוץ, בדקו עם נועה אם ההצעה עדיין מתאימה לה.';
    else note.textContent='הצוות קיבל את התשובה בלי לבקש הסבר ובלי לשבץ את נועה בתפקיד אחר.';
    fit(note);
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('short-round');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-short-rule]')];
  const a=panel.querySelector('#short-round-a'),b=panel.querySelector('#short-round-b'),note=panel.querySelector('#short-round-note');
  const rules={
    time:['לא מתאים: שלוש דקות זה יותר משתיים.','מתאים: דקה אחת היא פחות משתיים.','לפי מספר הדקות, רק סבב ב׳ קצר כאן. אם זו הכוונה, אמרו ״נסיים בתוך שתי דקות״.'],
    turn:['מתאים: לכל משתתפת היה תור אחד.','לא מתאים: חלק קיבלו שני תורות.','לפי מספר התורות, רק סבב א׳ קצר כאן. אם זו הכוונה, אמרו ״עד תור אחד לכל משתתפת, ואפשר גם לעבור״.']
  };
  function reset(){choices.forEach(button=>button.setAttribute('aria-pressed','false'));[a,b].forEach(el=>{el.hidden=true;el.textContent='';});note.textContent='';}
  choices.forEach(button=>button.addEventListener('click',()=>{
    choices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    const [textA,textB,summary]=rules[button.dataset.shortRule];
    a.textContent=textA;b.textContent=textB;a.hidden=false;b.hidden=false;note.textContent=summary;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('say-back');
  if(!panel)return;
  const choices=[...panel.querySelectorAll('[data-say-reply]')],note=panel.querySelector('#say-note'),plan=panel.querySelector('#say-plan');
  const text={
    echo:'השאלה גילתה שענת התכוונה לערימה הכחולה הקטנה. התוכנית תוקנה לפני שהתחלתם, בלי עבודה כפולה.',
    ok:'״סבבה״ לא בדקה כלום. אחר כך התברר שענת התכוונה לערימה הכחולה הקטנה, והצוות סידר את הקלפים פעמיים.'
  };
  function reset(){choices.forEach(button=>button.setAttribute('aria-pressed','false'));note.textContent='';plan.hidden=true;}
  choices.forEach(button=>button.addEventListener('click',()=>{
    choices.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    note.textContent=text[button.dataset.sayReply];plan.hidden=false;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=plan.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  }));
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('clarify-ask');
  if(!panel)return;
  const replies=[...panel.querySelectorAll('[data-clarify-reply]')],guesses=[...panel.querySelectorAll('[data-clarify-guess]')];
  const predict=panel.querySelector('#clarify-predict'),go=panel.querySelector('#clarify-go');
  const track=panel.querySelector('#clarify-track'),note=panel.querySelector('#clarify-note');
  const rows={
    ask:'שאלת הבהרה: נועם מפרט מה מטריד אותו, והשיחה ממשיכה.',
    advice:'עצה מיידית: נועם עונה ״נו, בסדר״ ועובר לנושא אחר.'
  };
  const rule='שאלת הבהרה טובה מחזירה את מה שהבנתם, ואז שואלת שאלה אחת שאי אפשר לענות עליה ב״כן״ או ״לא״.';
  function reset(){replies.forEach(b=>b.setAttribute('aria-pressed','false'));guesses.forEach(b=>b.setAttribute('aria-pressed','false'));predict.hidden=true;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';}
  replies.forEach(button=>button.addEventListener('click',()=>{
    replies.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    guesses.forEach(choice=>choice.setAttribute('aria-pressed','false'));
    predict.hidden=false;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';
  }));
  guesses.forEach(button=>button.addEventListener('click',()=>{
    guesses.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    go.disabled=false;
  }));
  go.addEventListener('click',()=>{
    const reply=replies.find(b=>b.getAttribute('aria-pressed')==='true');
    const guess=guesses.find(b=>b.getAttribute('aria-pressed')==='true');
    if(!reply||!guess)return;
    const chosen=reply.dataset.clarifyReply;
    track.textContent='';
    Object.entries(rows).forEach(([key,text])=>{
      const li=document.createElement('li');
      li.textContent=text;
      if(key===chosen)li.dataset.chosen='true';
      track.append(li);
    });
    track.hidden=false;
    const right=(chosen==='ask'&&guess.dataset.clarifyGuess==='more')||(chosen==='advice'&&guess.dataset.clarifyGuess==='stop');
    note.textContent=(right?'נכון. ':'לא בדיוק. ')+rule;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

(() => {
  const panel=document.getElementById('example-ask');
  if(!panel)return;
  const replies=[...panel.querySelectorAll('[data-example-reply]')],guesses=[...panel.querySelectorAll('[data-example-guess]')];
  const predict=panel.querySelector('#example-predict'),go=panel.querySelector('#example-go');
  const track=panel.querySelector('#example-track'),note=panel.querySelector('#example-note');
  const rows={
    why:'״למה?״: נועם עונה ״ככה, פשוט גדול עלינו״, והשיחה נתקעת.',
    example:'בקשה לדוגמה: נועם מספר מה קרה בטיול הקודם, והשיחה ממשיכה.'
  };
  const rule='בקשה לדוגמה נותנת לנועם משהו לספר, ולכן קל לו להמשיך. ״למה?״ לבדו דורש ממנו להצדיק את עצמו.';
  function reset(){replies.forEach(b=>b.setAttribute('aria-pressed','false'));guesses.forEach(b=>b.setAttribute('aria-pressed','false'));predict.hidden=true;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';}
  replies.forEach(button=>button.addEventListener('click',()=>{
    replies.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    guesses.forEach(choice=>choice.setAttribute('aria-pressed','false'));
    predict.hidden=false;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';
  }));
  guesses.forEach(button=>button.addEventListener('click',()=>{
    guesses.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    go.disabled=false;
  }));
  go.addEventListener('click',()=>{
    const reply=replies.find(b=>b.getAttribute('aria-pressed')==='true');
    const guess=guesses.find(b=>b.getAttribute('aria-pressed')==='true');
    if(!reply||!guess)return;
    const chosen=reply.dataset.exampleReply;
    track.textContent='';
    Object.entries(rows).forEach(([key,text])=>{
      const li=document.createElement('li');
      li.textContent=text;
      if(key===chosen)li.dataset.chosen='true';
      track.append(li);
    });
    track.hidden=false;
    const right=(chosen==='example'&&guess.dataset.exampleGuess==='story')||(chosen==='why'&&guess.dataset.exampleGuess==='short');
    note.textContent=(right?'נכון. ':'לא בדיוק. ')+rule;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();

// Optional: after the example, ask about the reason without asking the person to justify themselves.
(() => {
  const panel=document.getElementById('reason-ask');
  if(!panel)return;
  const replies=[...panel.querySelectorAll('[data-reason-reply]')],guesses=[...panel.querySelectorAll('[data-reason-guess]')];
  const predict=panel.querySelector('#reason-predict'),go=panel.querySelector('#reason-go');
  const track=panel.querySelector('#reason-track'),note=panel.querySelector('#reason-note');
  const rows={
    part:'״מה היה החלק שהרגיש כבד שם?״: נועם אומר ״ההליכה הארוכה בין התחנות״, ואפשר לשנות אותה.',
    blame:'״למה אתה חושב שהטיול גדול עלינו?״: נועם חוזר על ״כי הוא גדול עלינו״ ומתגונן.'
  };
  const rule='שאלה על החלק (מה) נותנת סיבה שאפשר לעבוד איתה. ״למה״ על האדם מבקש ממנו להצדיק את עצמו.';
  function reset(){replies.forEach(b=>b.setAttribute('aria-pressed','false'));guesses.forEach(b=>b.setAttribute('aria-pressed','false'));predict.hidden=true;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';}
  replies.forEach(button=>button.addEventListener('click',()=>{
    replies.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    guesses.forEach(choice=>choice.setAttribute('aria-pressed','false'));
    predict.hidden=false;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';
  }));
  guesses.forEach(button=>button.addEventListener('click',()=>{
    guesses.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    go.disabled=false;
  }));
  go.addEventListener('click',()=>{
    const reply=replies.find(b=>b.getAttribute('aria-pressed')==='true');
    const guess=guesses.find(b=>b.getAttribute('aria-pressed')==='true');
    if(!reply||!guess)return;
    const chosen=reply.dataset.reasonReply;
    track.textContent='';
    Object.entries(rows).forEach(([key,text])=>{
      const li=document.createElement('li');
      li.textContent=text;
      if(key===chosen)li.dataset.chosen='true';
      track.append(li);
    });
    track.hidden=false;
    const right=(chosen==='part'&&guess.dataset.reasonGuess==='specific')||(chosen==='blame'&&guess.dataset.reasonGuess==='defend');
    note.textContent=(right?'נכון. ':'לא בדיוק. ')+rule;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();
// Optional: the three follow-ups as one ordered chain.
(() => {
  const panel=document.getElementById('chain-order');
  if(!panel)return;
  const first=[...panel.querySelectorAll('[data-chain-first]')],second=[...panel.querySelectorAll('[data-chain-second]')];
  const next=panel.querySelector('#chain-next'),go=panel.querySelector('#chain-go');
  const track=panel.querySelector('#chain-track'),note=panel.querySelector('#chain-note');
  const choiceNames={back:'לחזור על מה שהבנתם',example:'לבקש דוגמה',reason:'לשאול על הסיבה'};
  const order=['back','example','reason'];
  const rows={
    back:'קודם חוזרים: ״אז אתה חושש שהטיול גדול עלינו.״',
    example:'אחר כך מבקשים דוגמה: ״אפשר דוגמה למשהו שקרה שכבר הרגיש ככה?״',
    reason:'ואז שואלים על הסיבה: ״מה היה החלק שהרגיש כבד שם?״'
  };
  const rule='החזרה מראה שהבנתם. הדוגמה נותנת לנועם מה לספר. שאלת הסיבה באה אחרי שיש על מה לדבר.';
  function reset(){first.forEach(b=>b.setAttribute('aria-pressed','false'));second.forEach(b=>b.setAttribute('aria-pressed','false'));next.hidden=true;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';}
  first.forEach(button=>button.addEventListener('click',()=>{
    first.forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    second.forEach(choice=>choice.setAttribute('aria-pressed','false'));
    next.hidden=false;go.disabled=true;track.hidden=true;track.textContent='';note.textContent='';
  }));
  second.forEach(button=>button.addEventListener('click',()=>{
    const picked=first.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.chainFirst;
    track.hidden=true;track.textContent='';
    const duplicate=button.dataset.chainSecond===picked;
    second.forEach(choice=>choice.setAttribute('aria-pressed',String(!duplicate&&choice===button)));
    if(duplicate){note.textContent='כל צעד פעם אחת. בחרו צעד אחר.';go.disabled=true;return;}
    go.disabled=false;note.textContent='';
  }));
  go.addEventListener('click',()=>{
    const one=first.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.chainFirst;
    const two=second.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.chainSecond;
    if(!one||!two)return;
    const picked=[one,two],shown=[...order];
    track.textContent='';
    shown.forEach((key,index)=>{
      const li=document.createElement('li');
      li.textContent=rows[key];
      if(picked[index]===key)li.dataset.chosen='true';
      track.append(li);
    });
    track.hidden=false;
    const correction=[];
    if(one!==order[0])correction.push(`בחרתם ״${choiceNames[one]}״ בהתחלה. כאן מתחילים בלחזור על מה שהבנתם.`);
    if(two!==order[1])correction.push(`בחרתם ״${choiceNames[two]}״ בשלב השני. כאן השלב השני הוא לבקש דוגמה.`);
    note.textContent=(correction.length?'לא בדיוק. '+correction.join(' ')+' ':'נכון. ')+rule;
    const top=document.querySelector('body > .race-return-map')?.getBoundingClientRect().top??innerHeight;
    const shift=note.getBoundingClientRect().bottom-top+8;
    if(shift>0)window.scrollBy({top:shift,behavior:'instant'});
  });
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{panel.open=false;reset();}));
})();
