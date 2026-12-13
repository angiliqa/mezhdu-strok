// Runs inside the app module after its initial render.
const messageHandler = window.webkit?.messageHandlers?.reader;
if (messageHandler) {
  const maxBytes = 8 * 1024 * 1024;

  function readSnapshot(raw) {
    if (typeof raw !== 'string' || raw.length > maxBytes || new TextEncoder().encode(raw).length > maxBytes) {
      throw new Error('Для восстановления нужен файл JSON размером до 8 МБ.');
    }
    const source = JSON.parse(raw);
    validate(source);
    // Keep only v1 data, including the fields used for restoring a book's old plan.
    return {
      version: 1,
      books: source.books.map(({id, title, author, plan, cover, finished}) =>
        ({id, title, author, plan, cover, finished})),
      days: [...source.days]
    };
  }

  function importSnapshot(raw) {
    const next = readSnapshot(raw);
    const previous = localStorage.getItem(STORAGE_KEY);
    // setItem preserves the old value if it throws, including on quota exhaustion.
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    try {
      state = load();
      readError = '';
      render();
    } catch (error) {
      if (previous === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, previous);
      refresh();
      throw error;
    }
    return true;
  }

  function quickAction(action) {
    if (action === 'add') {
      if (readError) throw new Error(readError);
      if (document.querySelector('dialog[open] .bk-form')) return true;
      filter = 'all';
      location.hash = 'shelf';
      openBookForm(null, handlers);
      return true;
    }
    if (action === 'mark') {
      const key = today();
      if (activeDays(load()).has(key)) {
        notify('Чтение уже отмечено');
        return true;
      }
      return handlers.onChange(next => {
        if (!activeDays(next).has(key)) next.days.push(key);
      }, 'Чтение отмечено');
    }
    throw new Error('Неизвестное действие.');
  }

  window.ReaderNative = Object.freeze({
    exportSnapshot() { return JSON.stringify(load()); },
    checkSnapshot(raw) {
      const source = readSnapshot(raw);
      return {books:source.books.length, days:activeDays(source).size};
    },
    importSnapshot,
    quickAction
  });

  const libraryButton = document.createElement('button');
  libraryButton.type = 'button';
  libraryButton.className = 'native-library';
  libraryButton.textContent = 'Моя библиотека';
  libraryButton.addEventListener('click', () => messageHandler.postMessage('library'));
  document.querySelector('.masthead-inner').append(libraryButton);
  messageHandler.postMessage('ready');
}
