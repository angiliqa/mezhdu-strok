import {activeDays, change, importPlannedBooks, load, parseDay, plural, shiftDay, STORAGE_KEY, streak, today} from './model.js';
import {openBookForm, renderBookList} from './books.js';
import {renderDiary, selectToday} from './diary.js';
import {icon} from './icons.js';

const view = document.querySelector('#view');
const addBook = document.querySelector('#add-book');
const pageTitles = {shelf:'Моя полка', diary:'Дневник чтения', finished:'Прочитано'};
const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const fmt = (date, options) => parseDay(date).toLocaleDateString('ru-RU', options);
const links = [...document.querySelectorAll('[data-page]')];
const countBooks = n => n + ' ' + plural(n, ['книга','книги','книг']);
let filter = 'all';
let state;
let renderedDay;
let toastTimer;
let readError = '';

for (const slot of document.querySelectorAll('[data-icon]')) slot.innerHTML = icon(slot.dataset.icon);

function page() {
  const name = location.hash.slice(1);
  return Object.hasOwn(pageTitles, name) ? name : 'shelf';
}

function notify(message) {
  const toast = document.querySelector('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
}

const handlers = {
  notify,
  onChange(mutator, message) {
    try {
      state = change(mutator);
    } catch (error) {
      notify(error.message);
      return false;
    }
    render();
    if (message) notify(message);
    return true;
  }
};

function newBook() {
  const now = today();
  const currentPlan = page() === 'shelf' && filter !== 'all'
    ? now.slice(0, filter === 'month' ? 7 : 4) : '';
  openBookForm(null, handlers, currentPlan, page() === 'finished');
}
addBook.addEventListener('click', newBook);

// Keep the picker attached when iOS brings the app back from Files and refreshes the shelf.
const bookFile = document.createElement('input');
bookFile.type = 'file';
bookFile.accept = '.json,application/json';
bookFile.hidden = true;
document.body.append(bookFile);
bookFile.addEventListener('change', async () => {
  const file = bookFile.files[0];
  if (!file) return;
  bookFile.value = '';
  if (file.size > 8 * 1024 * 1024) {
    notify('Выбери файл размером до 8 МБ.');
    return;
  }
  let raw;
  try {
    raw = await file.text();
  } catch {
    notify('Не удалось прочитать файл. Сохрани его на устройстве и попробуй ещё раз.');
    return;
  }
  try {
    const result = importPlannedBooks(raw);
    state = result.state;
    if (result.added) filter = 'all';
    render();
    view.querySelector('.import-books')?.focus({preventScroll:true});
    const action = plural(result.added, ['Добавлена', 'Добавлены', 'Добавлено']);
    notify(action+' '+countBooks(result.added)+'. Пропущено '+result.skipped+'.');
  } catch (error) {
    notify(error.message);
  }
});

function miniature() {
  return '<div class="mini-shelf" aria-hidden="true"><span class="spine a"></span><span class="spine b"></span><span class="spine c"></span><span class="spine d"></span><i>✦</i></div>';
}

function empty(container, heading, body, buttonText, action, symbol='plus') {
  container.innerHTML = '<div class="empty">' + miniature() +
    '<div class="empty-copy"><h3></h3><p></p></div><button type="button" class="empty-action"></button></div>';
  container.querySelector('h3').textContent = heading;
  container.querySelector('p').textContent = body;
  const button = container.querySelector('button');
  button.innerHTML = icon(symbol,16);
  button.append(buttonText);
  button.addEventListener('click', action);
}

function weekRange(first, last) {
  if (first.slice(0,7) === last.slice(0,7)) return parseDay(first).getDate()+'–'+fmt(last,{day:'numeric', month:'long'});
  return fmt(first,{day:'numeric', month:'short'})+' — '+fmt(last,{day:'numeric', month:'short'});
}

function overview() {
  const now = today();
  const marked = activeDays(state);
  const isMarked = marked.has(now);
  const days = streak(state);
  const finishedCount = state.books.filter(book => book.finished === now).length;
  const first = shiftDay(now, -((parseDay(now).getDay()+6)%7));
  const card = document.createElement('div');
  card.className = 'overview';
  const actionText = isMarked ? 'Открыть дневник' : 'Отметить чтение';
  card.innerHTML = '<section class="hero"><img class="hero-art" src="./assets/reading.webp" width="900" height="600" alt="">' +
    '<div class="hero-copy"><div class="hero-date eyebrow">'+icon('sun')+fmt(now,{weekday:'long'})+
    '</div><h2>'+(isMarked?'День с книгой':'Сегодня читала?')+'</h2><p>'+
    (isMarked?(finishedCount?'Сегодня ты прочитала '+finishedCount+' '+plural(finishedCount,['книгу','книги','книг'])+'.':'Сегодняшняя отметка уже в дневнике.'):'Даже одна страница считается.')+
    '</p><button class="hero-action" type="button">'+icon(isMarked?'arrow':'check')+actionText+'</button></div></section>'+
    '<section class="week-card"><div class="week-head"><div><h2>Моя неделя</h2><p class="week-range">'+weekRange(first,shiftDay(first,6))+
    '</p></div><a class="week-link" href="#diary" aria-label="Открыть календарь чтения">'+icon('arrow',17)+'</a></div>'+
    '<ol class="week" aria-label="Дни чтения на этой неделе"></ol><div class="week-totals"><span>'+icon('flame')+
    days+' '+plural(days,['день','дня','дней'])+' подряд</span><span>'+icon('book')+countBooks(finishedCount)+' сегодня</span></div></section>';
  const list = card.querySelector('.week');
  weekdays.forEach((weekday,index) => {
    const key = shiftDay(first,index);
    const li = document.createElement('li');
    if (key === now) { li.classList.add('now'); li.setAttribute('aria-current','date'); }
    if (marked.has(key)) li.classList.add('reading');
    const status = marked.has(key) ? ', день с чтением' : '';
    li.setAttribute('aria-label',fmt(key,{weekday:'long',day:'numeric',month:'long'})+status);
    li.innerHTML = '<small>'+weekday+'</small><span class="day-num">'+parseDay(key).getDate()+'</span>';
    list.append(li);
  });
  card.querySelector('.hero-action').addEventListener('click', () => {
    if (isMarked) { selectToday(); location.hash = 'diary'; return; }
    const key = today();
    handlers.onChange(next => {
      if (!activeDays(next).has(key)) next.days.push(key);
    }, 'Чтение отмечено');
  });
  return card;
}

function renderPlans() {
  const now = today();
  const all = state.books.filter(book => !book.finished);
  const books = all.filter(book => filter === 'all' || (filter === 'year' ? book.plan.startsWith(now.slice(0,4)) : book.plan === now.slice(0,7)));
  const section = document.createElement('section');
  section.className = 'plan-section';
  section.innerHTML = '<div class="section-head"><div class="section-title"><h2>Планы на чтение</h2><span class="count-pill">'+books.length+
    '</span></div><button type="button" class="import-books">Добавить книги из файла</button></div>'+
    '<div class="filters" role="group" aria-label="Срок чтения"></div><div class="book-content"></div>';
  section.querySelector('.import-books').addEventListener('click', () => bookFile.click());
  const controls = section.querySelector('.filters');
  for (const [value, label, name] of [['all','Все книги','layers'],['month','Этот месяц','calendar'],['year','Этот год','bookmark']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter';
    button.dataset.period = value;
    button.setAttribute('aria-pressed',String(filter === value));
    button.innerHTML = icon(name,14);
    button.append(label);
    button.addEventListener('click', () => {
      filter = value;
      render();
      view.querySelector('[data-period="'+value+'"]').focus({preventScroll:true});
    });
    controls.append(button);
  }
  const content = section.querySelector('.book-content');
  if (books.length) renderBookList(content,books,handlers);
  else if (filter === 'all') empty(content,'С какой книги начнём?', 'Добавь первую книгу и выбери, когда хочешь её прочитать.', 'Добавить книгу',newBook);
  else {
    const date = filter === 'month' ? fmt(now,{month:'long'}) : now.slice(0,4)+' год';
    empty(content,'Пока нет книг на '+date, 'Добавь книгу в этот план или поменяй срок в её карточке.', 'Добавить в план',newBook);
  }
  return section;
}

function render() {
  const current = page();
  const now = today();
  renderedDay = now;
  const title = pageTitles[current];
  document.getElementById('page-title').textContent = title;
  document.title = title+' · Между строк';
  document.getElementById('current-date').textContent = fmt(now,{day:'numeric',month:'long',year:'numeric'}).replace(/\s*г\.$/,'');
  for (const link of links) {
    if (link.dataset.page === current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  addBook.hidden = Boolean(readError) || current === 'diary';
  view.replaceChildren();
  if (readError) {
    const error = document.createElement('p');
    error.className = 'data-error';
    error.setAttribute('role','alert');
    error.textContent = readError;
    view.append(error);
    return;
  }
  if (current === 'shelf') view.append(overview(),renderPlans());
  if (current === 'diary') renderDiary(view,state,handlers);
  if (current === 'finished') {
    const books = state.books.filter(book => book.finished).sort((a,b) => b.finished.localeCompare(a.finished));
    if (books.length) renderBookList(view,books,handlers);
    else empty(view,'Какая книга уже прочитана?', 'Добавь её с датой окончания или нажми «Прочитала» у книги в планах.', 'Добавить прочитанную',newBook);
  }
}

function refresh() {
  try { state = load(); readError = ''; }
  catch (error) { readError = error.message; }
  render();
}

window.addEventListener('hashchange', () => { render(); window.scrollTo(0,0); });
window.addEventListener('storage', event => { if (!event.key || event.key === STORAGE_KEY) refresh(); });
window.addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden && today() !== renderedDay) refresh(); },15000);
refresh();
if (window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    notify('Офлайн-режим пока недоступен. Открой приложение ещё раз с интернетом.');
  });
}
