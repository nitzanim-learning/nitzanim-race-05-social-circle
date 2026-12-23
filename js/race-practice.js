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
