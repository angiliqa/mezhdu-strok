import { parseDay, SPHERES, today, uid } from "./model.js";

const colours = ["Бордовый", "Шалфейный", "Охра", "Синий", "Сливовый", "Терракотовый"];
const paths = {
  close: "M6 6l12 12M18 6 6 18",
  done: "m5 12 4 4L19 6",
  edit: "m4 20 4.5-1 11-11a1.7 1.7 0 0 0 0-2.4l-1.1-1.1a1.7 1.7 0 0 0-2.4 0l-11 11L4 20Zm10-13 3.2 3.2",
  back: "M9 5 4 10l5 5M5 10h8a6 6 0 0 1 0 12",
};

function node(tag, className, value) {
  const part = document.createElement(tag);
  if (className) part.className = className;
  if (value !== undefined) part.textContent = value;
  return part;
}

function symbol(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "bk-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

function button(label, className, onClick, iconName) {
  const el = node("button", className);
  el.type = "button";
  if (iconName) el.append(symbol(iconName));
  el.append(document.createTextNode(label));
  if (onClick) el.addEventListener("click", onClick);
  return el;
}

function cover(book) {
  const art = node("div", "bk-cover bk-palette-" + book.cover);
  art.setAttribute("aria-hidden", "true");
  const frame = node("div", "bk-cover-frame");
  frame.append(node("span", "bk-cover-line"), node("span", "bk-cover-type", book.title), node("span", "bk-cover-star", "✧"));
  art.append(frame);
  return art;
}

function planLabel(plan) {
  if (!plan) return "Без срока";
  if (plan.length === 4) return plan + " год";
  const raw = parseDay(plan + "-01").toLocaleDateString("ru-RU", {month:"long"});
  return raw.charAt(0).toUpperCase() + raw.slice(1) + " " + plan.slice(0, 4);
}

function finishedLabel(day) {
  return "Прочитана " + parseDay(day).toLocaleDateString("ru-RU", {
    day:"numeric", month:"long", year:"numeric"
  });
}

function updateStatus(book, finished, handlers) {
  const message = finished ? "Книга на полке «Прочитано»" : "Книга снова в планах";
  return handlers.onChange(state => {
    const current = state.books.find(row => row.id === book.id);
    if (!current) throw new Error("Книга не найдена на полке.");
    if (!finished || !current.finished) current.finished = finished;
  }, message);
}

export function renderBookList(container, books, handlers) {
  const list = node("ul", "bk-list");
  for (const book of books) {
    const row = node("li", "bk-row");
    const detail = button("", "bk-row-detail", () => openBookDetails(book, handlers));
    detail.setAttribute("aria-label", "Открыть книгу «" + book.title + "»");
    const text = node("span", "bk-row-copy");
    text.append(node("span", "bk-title", book.title));
    if (book.author) text.append(node("span", "bk-author", book.author));
    text.append(node("span", "bk-row-meta", book.finished ? finishedLabel(book.finished) : planLabel(book.plan)));
    detail.append(cover(book), text);
    row.append(detail);
    if (!book.finished) {
      const finish = button("Прочитала", "bk-quick", () => updateStatus(book, today(), handlers), "done");
      finish.setAttribute("aria-label", "Прочитала «" + book.title + "»");
      row.append(finish);
    }
    list.append(row);
  }
  container.replaceChildren(list);
}

let currentDialog = null;

function dialogFor(heading) {
  if (currentDialog?.open) currentDialog.close();
  const dialog = node("dialog", "bk-dialog");
  currentDialog = dialog;
  const section = node("div", "bk-sheet");
  const header = node("header", "bk-dialog-header");
  const title = node("h2", "bk-dialog-title", heading);
  title.id = "book-heading-" + uid();
  dialog.setAttribute("aria-labelledby", title.id);
  const close = button("", "bk-close", () => dialog.close(), "close");
  close.setAttribute("aria-label", "Закрыть");
  header.append(title, close);
  section.append(header);
  dialog.append(section);
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    if (currentDialog === dialog) currentDialog = null;
    dialog.remove();
    if (!currentDialog) document.body.classList.remove("bk-dialog-visible");
  }, {once:true});
  // A click starting inside a field and ending outside should keep the draft open.
  let onBackdrop = false;
  dialog.addEventListener("pointerdown", event => { onBackdrop = event.target === dialog; });
  dialog.addEventListener("click", event => {
    if (onBackdrop && event.target === dialog) dialog.close();
    onBackdrop = false;
  });
  const error = node("p", "bk-inline-error");
  error.hidden = true;
  error.setAttribute("role", "alert");
  const showError = (message = "Не удалось сохранить изменения. Введённые данные остались в карточке.") => {
    error.textContent = message;
    error.hidden = false;
  };
  const show = () => {
    section.append(error);
    dialog.showModal();
    document.body.classList.add("bk-dialog-visible");
  };
  return {dialog, section, show, showError};
}

function labelledInput(caption, initial, optional = false) {
  const label = node("label", "bk-field");
  const name = node("span", "bk-label", caption);
  if (optional) name.append(node("span", "bk-optional", "необязательно"));
  const input = node("input", "bk-input");
  input.type = "text";
  input.value = initial || "";
  input.maxLength = 200;
  input.autocomplete = "off";
  input.autocapitalize = "sentences";
  label.append(name, input);
  return { label, input };
}

function choices(caption, className) {
  const fieldset = node("fieldset", className);
  fieldset.append(node("legend", "bk-label", caption));
  return fieldset;
}

function radio(name, value, checked) {
  const control = node("input", "bk-radio");
  control.type = "radio";
  control.name = name;
  control.value = value;
  control.checked = checked;
  return control;
}

function sphereControl(initial) {
  const field = node("details", "bk-sphere-picker");
  const summary = node("summary");
  const valueLabel = node("span", "bk-sphere-value");
  summary.append(node("span", "bk-label", "Сферы"), valueLabel);
  const options = node("div", "bk-sphere-options");
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "Сферы книги");
  for (const {id, label} of SPHERES) {
    const option = node("label");
    const check = node("input");
    check.type = "checkbox";
    check.value = id;
    check.checked = initial.includes(id);
    option.append(check, node("span", "", label));
    options.append(option);
  }
  const value = () => Array.from(options.querySelectorAll("input:checked"), input => input.value);
  function updateSummary() {
    const checked = options.querySelectorAll("input:checked");
    if (checked.length > 1) valueLabel.textContent = "Выбрано " + checked.length;
    else valueLabel.textContent = checked.length ? checked[0].parentElement.textContent : "Выбрать";
  }
  options.addEventListener("change", updateSummary);
  updateSummary();
  field.append(summary, options);
  return {field, value};
}

function planControl(originalPlan) {
  const thisMonth = today().slice(0, 7);
  const thisYear = thisMonth.slice(0, 4);
  const field = choices("Когда прочитать", "bk-choices");
  const options = node("div", "bk-segments");
  const extra = node("div", "bk-plan-extra");
  const monthLabel = node("label", "bk-field");
  monthLabel.append(node("span", "bk-sr", "Месяц плана"));
  const month = node("input", "bk-input");
  month.type = "month";
  month.min = originalPlan.length === 7 && originalPlan < thisMonth ? originalPlan : thisMonth;
  month.max = "9999-12";
  month.value = originalPlan.length === 7 ? originalPlan : thisMonth;
  monthLabel.append(month);

  const yearLabel = node("label", "bk-field");
  yearLabel.append(node("span", "bk-sr", "Год плана"));
  const year = node("input", "bk-input");
  year.type = "number";
  year.inputMode = "numeric";
  year.min = originalPlan && originalPlan.slice(0, 4) < thisYear ? originalPlan.slice(0, 4) : thisYear;
  year.max = "9999";
  year.step = "1";
  year.value = originalPlan ? originalPlan.slice(0, 4) : thisYear;
  yearLabel.append(year);

  let mode = originalPlan.length === 7 ? "month" : originalPlan ? "year" : "none";
  function select(kind) {
    mode = kind;
    month.disabled = kind !== "month";
    year.disabled = kind !== "year";
    month.required = !month.disabled;
    year.required = !year.disabled;
    extra.replaceChildren();
    if (kind === "month") extra.append(monthLabel);
    if (kind === "year") extra.append(yearLabel);
  }
  for (const [kind, caption] of [["none","Без срока"], ["month","Месяц"], ["year","Год"]]) {
    const label = node("label", "bk-segment");
    const item = radio("book-plan", kind, mode === kind);
    item.addEventListener("change", () => select(kind));
    label.append(item, node("span", "", caption));
    options.append(label);
  }
  select(mode);
  field.append(options, extra);
  return {field, value: () => mode === "month" ? month.value : mode === "year" ? String(Number(year.value)) : ""};
}

function colourControl(initial) {
  const field = choices("Цвет обложки", "bk-choices");
  const options = node("div", "bk-colours");
  let selected = initial;
  colours.forEach((name, i) => {
    const label = node("label", "bk-colour");
    const item = radio("book-colour", String(i), selected === i);
    item.setAttribute("aria-label", name);
    item.addEventListener("change", () => { selected = i; });
    const circle = node("span", "bk-swatch bk-palette-" + i);
    circle.append(symbol("done"));
    label.append(item, circle);
    options.append(label);
  });
  field.append(options);
  return {field, value: () => selected};
}

function completionControl(initial, onUpdate) {
  const block = node("div", "bk-completion");
  const label = node("label", "bk-completion-check");
  const check = node("input");
  check.type = "checkbox";
  check.checked = Boolean(initial);
  label.append(check, node("span", "", "Уже прочитала"));

  const dateLabel = node("label", "bk-field");
  dateLabel.append(node("span", "bk-label", "Дата окончания"));
  const date = node("input", "bk-input");
  date.type = "date";
  date.max = today();
  date.min = "0001-01-01";
  date.value = initial || today();
  dateLabel.append(date);
  block.append(label);
  function refresh() {
    date.disabled = !check.checked;
    date.required = check.checked;
    if (check.checked) block.append(dateLabel);
    else dateLabel.remove();
    onUpdate(check.checked);
  }
  check.addEventListener("change", refresh);
  date.addEventListener("focus", () => { date.max = today(); });
  refresh();
  return {field:block, value: () => check.checked ? date.value : null};
}

export function openBookForm(bookOrNull, handlers, defaultPlan = "", defaultFinished = false, defaultSpheres = []) {
  const book = bookOrNull;
  const {dialog, section, show, showError} = dialogFor(book ? "Изменить книгу" : "Добавить книгу");
  const form = node("form", "bk-form");
  const title = labelledInput("Название книги", book?.title);
  title.input.required = true;
  title.input.placeholder = "Название";
  const author = labelledInput("Автор", book?.author, true);
  author.input.placeholder = "Имя автора";
  title.input.addEventListener("input", () => title.input.setCustomValidity(""));
  const plan = planControl(book?.plan ?? defaultPlan);
  const initialSpheres = book?.spheres ?? defaultSpheres;
  const spheres = sphereControl(initialSpheres);
  const finish = completionControl(book ? book.finished : (defaultFinished ? today() : null), checked => {
    plan.field.hidden = checked;
    plan.field.disabled = checked;
  });
  const colour = colourControl(book?.cover ?? 0);
  const save = button(book ? "Сохранить" : "Добавить на полку", "bk-main-action");
  save.type = "submit";
  form.append(title.label, author.label, spheres.field, finish.field, plan.field, colour.field, save);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = title.input.value.trim();
    if (!name) {
      title.input.setCustomValidity("Введи название книги.");
      title.input.reportValidity();
      return;
    }
    const finished = finish.value();
    const planned = finished ? (book?.plan ?? "") : plan.value();
    const fields = {title:name, author:author.input.value.trim(), plan:planned, cover:colour.value(), finished};
    const selected = spheres.value();
    const ok = handlers.onChange(state => {
      if (!book) {
        if (selected.length) fields.spheres = selected;
        state.books.unshift({id:uid(), ...fields});
        return;
      }
      const current = state.books.find(row => row.id === book.id);
      if (!current) throw new Error("Книга не найдена на полке.");
      if (selected.length !== initialSpheres.length || selected.some(id => !initialSpheres.includes(id))) {
        current.spheres = selected;
      }
      for (const [key, value] of Object.entries(fields)) {
        if (value !== book[key]) current[key] = value;
      }
    }, book ? "Изменения сохранены" : (finished ? "Книга на полке «Прочитано»" : "Книга добавлена на полку"));
    if (ok) dialog.close();
    else showError();
  });
  section.append(form);
  show();
}

export function openBookDetails(book, handlers) {
  const {dialog, section, show, showError} = dialogFor("Карточка книги");
  const top = node("div", "bk-detail-top");
  const copy = node("div", "bk-detail-copy");
  copy.append(node("h3", "bk-detail-title", book.title));
  if (book.author) copy.append(node("p", "bk-detail-author", book.author));
  copy.append(node("p", "bk-detail-plan", book.finished ? finishedLabel(book.finished) : planLabel(book.plan)));
  top.append(cover(book), copy);
  const sphereLinks = node("nav", "bk-sphere-links");
  sphereLinks.setAttribute("aria-label", "Сферы книги");
  for (const {id, label} of SPHERES) {
    if (!book.spheres?.includes(id)) continue;
    const link = node("a", "", label);
    link.href = "#spheres/" + id;
    link.addEventListener("click", () => dialog.close());
    sphereLinks.append(link);
  }
  const actions = node("div", "bk-detail-actions");
  const change = button(book.finished ? "Вернуть в планы" : "Прочитала", "bk-main-action", () => {
    if (updateStatus(book, book.finished ? null : today(), handlers)) dialog.close();
    else showError();
  }, book.finished ? "back" : "done");
  const edit = button("Редактировать", "bk-secondary-action", () => {
    dialog.close();
    openBookForm(book, handlers);
  }, "edit");
  const remove = button("Удалить книгу", "bk-delete", () => {
    const prompt = node("p", "bk-delete-prompt", "Удалить «" + book.title + "»?");
    const cancel = button("Оставить книгу", "bk-secondary-action", () => {
      actions.replaceChildren(change, edit, remove);
      remove.focus();
    });
    const confirm = button("Удалить", "bk-main-action", () => {
      const ok = handlers.onChange(state => {
        const index = state.books.findIndex(row => row.id === book.id);
        if (index >= 0) state.books.splice(index, 1);
      }, "Книга удалена");
      if (ok) dialog.close();
      else showError("Не удалось удалить книгу. Попробуй ещё раз.");
    });
    actions.replaceChildren(prompt, cancel, confirm);
    cancel.focus();
  });
  actions.append(change, edit, remove);
  section.append(top);
  if (sphereLinks.childElementCount) section.append(sphereLinks);
  section.append(actions);
  show();
}
