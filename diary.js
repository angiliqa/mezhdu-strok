import {activeDays, dateKey, parseDay, plural, streak, today, toggleDay} from './model.js';

const weekdayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const fmtMonth = new Intl.DateTimeFormat('ru', {month: 'long', year: 'numeric'});
const fmtDay = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'long'});
const fmtLong = new Intl.DateTimeFormat('ru', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const fmtWeekday = new Intl.DateTimeFormat('ru', {weekday: 'long'});

let lastToday;
let selected;

function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

const paths = {
  left: 'M15 18l-6-6 6-6', right: 'M9 6l6 6-6 6', plus: 'M12 5v14M5 12h14',
  check: 'm4 12 5 5L20 6',
  book: 'M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14'
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'diary-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

function button(label, className, action) {
  const result = el('button', className, label);
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}

function arrow(direction, disabled, action) {
  const label = direction === 'left' ? 'Предыдущий месяц' : 'Следующий месяц';
  const result = button('', 'diary-arrow', action);
  result.setAttribute('aria-label', label);
  result.dataset.diaryFocus = direction;
  result.append(icon(direction));
  result.disabled = disabled;
  return result;
}

function monthShift(key, delta, now) {
  const day = parseDay(key);
  const desired = day.getDate();
  day.setDate(1);
  day.setMonth(day.getMonth() + delta);
  const end = new Date(day);
  end.setMonth(end.getMonth() + 1, 0);
  day.setDate(Math.min(desired, end.getDate()));
  return dateKey(day) > now ? now : dateKey(day);
}

function metric(value, label) {
  const box = el('div', 'diary-metric');
  box.append(el('strong', '', String(value)), el('span', '', label));
  return box;
}

export function selectToday() {
  selected = today();
}

export function renderDiary(container, state, actions) {
  const now = today();
  if (!selected || (lastToday !== now && selected === lastToday) || selected > now) selected = now;
  lastToday = now;
  const marked = activeDays(state);
  const date = parseDay(selected);
  const month = selected.slice(0, 7);
  const currentMonth = now.slice(0, 7);
  const calendar = el('section', 'diary-calendar');
  calendar.setAttribute('aria-label', 'Календарь чтения');
  const head = el('div', 'diary-calendar-head');
  const monthName = fmtMonth.format(date).replace(/\s*г\.$/, '');
  const heading = el('h2', '', monthName[0].toLocaleUpperCase('ru') + monthName.slice(1));
  head.append(heading);
  const nav = el('div', 'diary-month-nav');

  function select(key, focus) {
    selected = key;
    renderDiary(container, state, actions);
    const target = container.querySelector('[data-diary-focus="' + focus + '"]:not(:disabled)')
      || container.querySelector('[aria-pressed="true"]');
    target?.focus({preventScroll: true});
  }

  if (selected !== now) {
    const back = button('Сегодня', 'diary-today-link', () => select(now, now));
    nav.append(back);
  }
  nav.append(
    arrow('left', month === '0001-01', () => select(monthShift(selected, -1, now), 'left')),
    arrow('right', month >= currentMonth, () => select(monthShift(selected, 1, now), 'right'))
  );
  head.append(nav);
  const grid = el('div', 'diary-grid');
  for (const weekday of weekdayNames) grid.append(el('span', 'diary-weekday', weekday));
  const first = parseDay(month + '-01');
  const last = new Date(first);
  last.setMonth(last.getMonth() + 1, 0);
  for (let n = 0; n < (first.getDay() + 6) % 7; n++) grid.append(el('span'));
  for (let n = 1; n <= last.getDate(); n++) {
    const key = month + '-' + String(n).padStart(2, '0');
    const day = button(String(n), 'diary-day', () => select(key, key));
    day.dataset.diaryFocus = key;
    day.setAttribute('aria-pressed', String(key === selected));
    day.setAttribute('aria-label', fmtLong.format(parseDay(key)) + (marked.has(key) ? ', день с чтением' : ''));
    if (key === now) day.setAttribute('aria-current', 'date');
    if (marked.has(key)) day.classList.add('diary-mark');
    day.disabled = key > now;
    grid.append(day);
  }
  const inMonth = [...marked].filter(key => key.slice(0, 7) === month).length;
  const series = streak(state, now);
  const metrics = el('div', 'diary-metrics');
  metrics.append(
    metric(inMonth, plural(inMonth, ['день с чтением', 'дня с чтением', 'дней с чтением']) + ' за месяц'),
    metric(series, plural(series, ['день', 'дня', 'дней']) + ' подряд сейчас')
  );
  calendar.append(head, grid, metrics);

  const detail = el('section', 'diary-detail');
  detail.setAttribute('aria-label', 'Чтение за выбранный день');
  const weekday = fmtWeekday.format(date);
  detail.append(el('p', 'diary-day-label', weekday), el('h2', '', fmtDay.format(date)));
  const manual = state.days.includes(selected);
  const finished = state.books.filter(book => book.finished === selected);
  const active = marked.has(selected);
  const status = el('p', 'diary-status', active ? 'День с чтением' : 'Чтение пока не отмечено');
  if (active) status.prepend(icon('check'));
  detail.append(status);

  if (manual || !finished.length) {
    const key = selected;
    const label = manual ? 'Снять отметку' : 'Отметить чтение';
    const mark = button(label, manual ? 'diary-action diary-action-secondary' : 'diary-action', () => {
      actions.onChange(next => {
        if (next.days.includes(key) === manual) toggleDay(next, key);
      }, manual ? 'Отметка снята' : 'Чтение отмечено');
    });
    if (!manual) mark.prepend(icon('plus'));
    detail.append(mark);
  }
  const books = el('div', 'diary-finishes');
  const booksHead = el('h3', '', 'Прочитано за день');
  booksHead.append(el('span', 'diary-count', String(finished.length)));
  books.append(booksHead);
  if (!finished.length) {
    books.append(el('p', 'diary-empty', 'В этот день ты ещё не закончила ни одной книги.'));
  } else {
    const list = el('ul', 'diary-finished-list');
    for (const book of finished) {
      const row = el('li');
      const marker = el('span', 'diary-book-icon');
      marker.append(icon('book'));
      const info = el('div', 'diary-book-info');
      info.append(el('strong', '', book.title));
      if (book.author) info.append(el('small', '', book.author));
      row.append(marker, info);
      list.append(row);
    }
    books.append(list);
  }
  detail.append(books);
  const layout = el('div', 'diary-layout');
  layout.append(calendar, detail);
  container.replaceChildren(layout);
}
