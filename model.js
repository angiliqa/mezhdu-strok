export const STORAGE_KEY = 'mezhdu-strok.v1';
export const SPHERES = [
  {id: 'expression', label: 'Женственность и самовыражение'},
  {id: 'psychology', label: 'Психология'},
  {id: 'creativity', label: 'Креативность и идеи для съёмок'},
  {id: 'storytelling', label: 'Сценарии и сторителлинг'},
  {id: 'communication', label: 'Общение и влияние'},
  {id: 'business', label: 'Бизнес и личный бренд'},
  {id: 'strategy', label: 'Стратегия и теория игр'},
  {id: 'spirituality', label: 'Духовные практики'}
];

const sphereIds = new Set(SPHERES.map(sphere => sphere.id));
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const damaged = 'Сохранённые данные не удалось прочитать. Они остались на устройстве.';

export function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [year, month, day].join('-');
}

export function today() {
  return dateKey(new Date());
}

export function parseDay(key) {
  if (typeof key !== 'string' || !dayPattern.test(key)) throw new RangeError('Некорректная дата.');
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month - 1, day);
  if (dateKey(date) !== key) throw new RangeError('Некорректная дата.');
  return date;
}

export function shiftDay(key, delta) {
  const date = parseDay(key);
  date.setDate(date.getDate() + delta);
  return dateKey(date);
}

export function uid() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function validate(state) {
  if (state?.version !== 1 || !Array.isArray(state.days) || !Array.isArray(state.books)) {
    throw new Error(damaged);
  }
  const ids = new Set();
  for (const book of state.books) {
    if (!book || typeof book.id !== 'string' || !book.id || ids.has(book.id)
        || typeof book.title !== 'string' || !book.title.trim() || typeof book.author !== 'string'
        || typeof book.plan !== 'string' || !Number.isInteger(book.cover) || book.cover < 0 || book.cover > 5) {
      throw new Error(damaged);
    }
    if (book.plan !== '' && !/^\d{4}$/.test(book.plan) && !monthPattern.test(book.plan)) throw new Error(damaged);
    if (book.finished !== null) parseDay(book.finished);
    if (book.spheres !== undefined && (!Array.isArray(book.spheres)
        || book.spheres.some(id => !sphereIds.has(id))
        || new Set(book.spheres).size !== book.spheres.length)) throw new Error(damaged);
    ids.add(book.id);
  }
  for (const key of state.days) parseDay(key);
  if (new Set(state.days).size !== state.days.length) throw new Error(damaged);
}

function decode(raw) {
  if (raw === null) return {version: 1, books: [], days: []};
  try {
    const state = JSON.parse(raw);
    validate(state);
    return state;
  } catch {
    throw new Error(damaged);
  }
}

function read() {
  try {
    return globalThis.localStorage.getItem(STORAGE_KEY);
  } catch {
    throw new Error('Включи доступ к хранилищу сайта, чтобы открыть свою полку.');
  }
}

export function load() {
  return decode(read());
}

export function change(mutator) {
  const before = read();
  const state = decode(before);
  mutator(state);
  validate(state);
  if (read() !== before) throw new Error('Полка изменилась в другой вкладке. Повтори действие.');
  const serialized = JSON.stringify(state);
  if (serialized === before) return state;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    throw new Error('Не удалось сохранить изменения. Проверь свободное место и доступ к хранилищу сайта.');
  }
  return state;
}

function bookKey({title, author}) {
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
    .replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();
  return JSON.stringify([normalize(title), normalize(author)]);
}

export function importPlannedBooks(raw) {
  let source;
  try {
    source = JSON.parse(raw);
    validate(source);
  } catch {
    throw new Error('Выбери JSON-файл библиотеки «Между строк» версии 1.');
  }
  let added = 0;
  let updated = 0;
  const state = change(current => {
    const byId = new Map(current.books.map(book => [book.id, book]));
    const byTitle = new Map();
    for (const book of current.books) {
      const key = bookKey(book);
      // Multiple manually entered copies cannot be distinguished by title alone.
      byTitle.set(key, byTitle.has(key) ? null : book);
    }
    for (const book of source.books) {
      const key = bookKey(book);
      const identified = byId.get(book.id);
      if (identified || byTitle.has(key)) {
        // A renamed book keeps its ID. Conflicting matches must not change another copy.
        if (identified && byTitle.has(key) && bookKey(identified) !== key) continue;
        const existing = identified ?? byTitle.get(key);
        if (existing && existing.spheres === undefined && book.spheres?.length) {
          existing.spheres = book.spheres;
          updated++;
        }
        continue;
      }
      if (book.finished) continue;
      const {id, title, author, cover, spheres} = book;
      const newBook = {id, title, author, cover, plan: '', finished: null};
      if (spheres !== undefined) newBook.spheres = spheres;
      current.books.push(newBook);
      byId.set(id, newBook);
      byTitle.set(key, newBook);
      added++;
    }
  });
  return {state, added, updated, skipped: source.books.length - added - updated};
}

export function activeDays(state) {
  const days = new Set(state.days);
  for (const book of state.books) {
    if (book.finished) days.add(book.finished);
  }
  return days;
}

export function streak(state, asOf = today()) {
  const days = activeDays(state);
  let key = days.has(asOf) ? asOf : shiftDay(asOf, -1);
  let count = 0;
  while (days.has(key)) {
    count += 1;
    key = shiftDay(key, -1);
  }
  return count;
}

export function toggleDay(state, key) {
  parseDay(key);
  if (key > today()) throw new Error('Отметку можно поставить за сегодняшний или прошедший день.');
  if (state.days.includes(key)) state.days = state.days.filter(day => day !== key);
  else state.days.push(key);
}

export function plural(n, [one, few, many]) {
  const value = Math.abs(n);
  if (value % 100 >= 11 && value % 100 <= 14) return many;
  if (value % 10 === 1) return one;
  if (value % 10 >= 2 && value % 10 <= 4) return few;
  return many;
}
