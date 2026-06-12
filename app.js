"use strict";

const API_URL = "https://jsonplaceholder.typicode.com";
const STORAGE_PREFIX = "todos:";
const SAVE_DELAY = 1000;

const app = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");

let currentTodos = [];
let currentUserId = null;

document.addEventListener("click", handleDocumentClick);
window.addEventListener("popstate", renderRoute);
renderRoute();

function handleDocumentClick(event) {
    const link = event.target.closest("[data-link]");
    if (link) {
        event.preventDefault();
        navigate(link.getAttribute("href"));
        return;
    }

    const button = event.target.closest("[data-action]");
    if (!button) return;

    if (button.dataset.action === "add") openTodoForm();

    if (button.dataset.action === "edit") {
        const todo = currentTodos.find((item) => item.id === Number(button.dataset.id));
        if (todo) openTodoForm(todo);
    }

    if (button.dataset.action === "delete") {
        deleteTodo(Number(button.dataset.id), button);
    }
}

function navigate(path) {
    history.pushState({}, "", path);
    renderRoute();
}

async function renderRoute() {
    closeTodoForm();
    const match = location.pathname.match(/^\/users\/(\d+)\/todos\/?$/);

    if (location.pathname === "/" || location.pathname === "/index.html") {
        await renderUsersPage();
    } else if (match) {
        await renderTodosPage(Number(match[1]));
    } else {
        renderNotFound();
    }
}

async function renderUsersPage() {
    currentUserId = null;
    currentTodos = [];
    setLoading("Завантажуємо користувачів...");

    try {
        const users = await fetchJson(`${API_URL}/users`);
        const heading = createPageHeading(
            "Користувачі",
            "Оберіть користувача, щоб переглянути та змінити його задачі."
        );
        const grid = el("div", "grid");

        users.forEach((user) => {
            const card = el("a", "user-card");
            card.href = `/users/${user.id}/todos`;
            card.dataset.link = "";

            const company = el("p");
            company.append(el("strong", "", "Компанія: "), user.company.name);
            const email = el("p");
            email.append(el("strong", "", "Email: "), user.email);
            card.append(el("h2", "", user.name), company, email);
            grid.append(card);
        });

        app.replaceChildren(heading, grid);
        document.title = "Користувачі | Task Manager";
    } catch (error) {
        renderError("Не вдалося завантажити користувачів.", error);
    }
}

async function renderTodosPage(userId) {
    currentUserId = userId;
    setLoading("Завантажуємо задачі...");

    try {
        const [todos, user] = await Promise.all([getTodos(userId), getUser(userId)]);
        currentTodos = todos;
        renderTodosList(user);
    } catch (error) {
        renderError("Не вдалося завантажити задачі.", error);
    }
}

function renderTodosList(user) {
    const userName = user ? user.name : `Користувач #${currentUserId}`;
    const toolbar = el("div", "toolbar");
    const backLink = el("a", "back-link", "← До користувачів");
    backLink.href = "/";
    backLink.dataset.link = "";
    toolbar.append(backLink, createButton("Додати", "button", "add"));

    const content = currentTodos.length ? createTodoList() : createEmptyState();
    app.replaceChildren(
        toolbar,
        createPageHeading(`Задачі: ${userName}`, `Список користувача #${currentUserId}`),
        content
    );
    document.title = `Задачі ${userName} | Task Manager`;
}

function createTodoList() {
    const list = el("ul", "todo-list");

    currentTodos.forEach((todo) => {
        const item = el("li", "todo-item");
        const details = el("div");
        const meta = el("div", "todo-meta");
        meta.append(
            el(
                "span",
                `status ${todo.completed ? "status-completed" : "status-pending"}`,
                todo.completed ? "Виконано" : "Не виконано"
            ),
            el("span", "", `ID: ${todo.id}`)
        );
        details.append(el("h2", "todo-title", todo.title), meta);

        const actions = el("div", "actions");
        const edit = createButton("Редагувати", "button button-secondary", "edit");
        const remove = createButton("Видалити", "button button-danger", "delete");
        edit.dataset.id = todo.id;
        remove.dataset.id = todo.id;
        actions.append(edit, remove);
        item.append(details, actions);
        list.append(item);
    });

    return list;
}

function createEmptyState() {
    const state = el("div", "state");
    state.append(
        el("h2", "", "Задач поки немає"),
        el("p", "", "Натисніть «Додати», щоб створити першу задачу.")
    );
    return state;
}

function openTodoForm(todo = null) {
    const backdrop = el("div", "modal-backdrop");
    const modal = el("section", "modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "todo-form-title");

    const title = el("h2", "", todo ? "Редагувати задачу" : "Додати задачу");
    title.id = "todo-form-title";
    const form = document.createElement("form");
    form.append(
        createFormField("userId", "ID користувача", "number", todo?.userId ?? ""),
        createFormField("id", "ID задачі", "number", todo?.id ?? ""),
        createFormField("title", "Назва задачі", "text", todo?.title ?? ""),
        createStatusField(todo?.completed)
    );

    const actions = el("div", "form-actions");
    const cancel = createButton("Відміна", "button button-secondary");
    const save = createButton("Зберегти", "button");
    save.type = "submit";
    cancel.addEventListener("click", closeTodoForm);
    form.addEventListener("submit", (event) => saveTodo(event, todo, save, cancel));
    backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) closeTodoForm();
    });

    actions.append(cancel, save);
    form.append(actions);
    modal.append(title, form);
    backdrop.append(modal);
    modalRoot.replaceChildren(backdrop);
    document.body.style.overflow = "hidden";
    form.elements.userId.focus();
}

function createFormField(name, labelText, type, value) {
    const wrapper = el("div", "form-field");
    const label = el("label", "", labelText);
    const input = document.createElement("input");
    label.htmlFor = `todo-${name}`;
    Object.assign(input, {
        id: `todo-${name}`,
        name,
        type,
        value,
        required: true
    });
    if (type === "number") {
        input.min = "1";
        input.step = "1";
    }
    wrapper.append(label, input);
    return wrapper;
}

function createStatusField(completed) {
    const wrapper = el("div", "form-field");
    const label = el("label", "", "Статус");
    const select = document.createElement("select");
    label.htmlFor = "todo-completed";
    select.id = "todo-completed";
    select.name = "completed";
    select.required = true;

    [["", "Оберіть статус"], ["false", "Не виконано"], ["true", "Виконано"]]
        .forEach(([value, text]) => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = text;
            select.append(option);
        });

    if (typeof completed === "boolean") select.value = String(completed);
    wrapper.append(label, select);
    return wrapper;
}

async function saveTodo(event, original, saveButton, cancelButton) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const todo = {
        userId: Number(data.get("userId")),
        id: Number(data.get("id")),
        title: String(data.get("title")).trim(),
        completed: data.get("completed") === "true"
    };

    if (!todo.title) {
        showFieldError(form.elements.title, "Введіть назву задачі.");
        return;
    }

    const duplicate = currentTodos.some(
        (item) => item.id === todo.id && item.id !== original?.id
    );
    if (duplicate) {
        showFieldError(form.elements.id, "Задача з таким ID вже існує.");
        return;
    }

    setBusy([saveButton, cancelButton], true);

    try {
        await delay(SAVE_DELAY);
        const nextTodos = original
            ? currentTodos.map((item) => item.id === original.id ? todo : item)
            : [...currentTodos, todo];
        saveTodos(currentUserId, nextTodos);
        currentTodos = nextTodos;
        closeTodoForm();
        alert("Дані збережено");
        await renderTodosPage(currentUserId);
    } catch (error) {
        alert(errorMessage(error));
        setBusy([saveButton, cancelButton], false);
    }
}

async function deleteTodo(todoId, clickedButton) {
    const buttons = [...app.querySelectorAll("[data-action]")];
    setBusy(buttons, true);

    try {
        await delay(SAVE_DELAY);
        const nextTodos = currentTodos.filter((todo) => todo.id !== todoId);
        saveTodos(currentUserId, nextTodos);
        currentTodos = nextTodos;
        alert("Задачу видалено");
        await renderTodosPage(currentUserId);
    } catch (error) {
        alert(errorMessage(error));
        setBusy(buttons, false);
        clickedButton.focus();
    }
}

async function getTodos(userId) {
    const key = `${STORAGE_PREFIX}${userId}`;
    const saved = localStorage.getItem(key);

    if (saved !== null) {
        try {
            const parsed = JSON.parse(saved);
            if (!Array.isArray(parsed)) throw new Error("Неправильний формат збережених задач.");
            return parsed;
        } catch (error) {
            if (error instanceof SyntaxError) {
                throw new Error("Не вдалося прочитати збережені задачі.");
            }
            throw error;
        }
    }

    const todos = await fetchJson(`${API_URL}/users/${userId}/todos`);
    saveTodos(userId, todos);
    return todos;
}

async function getUser(userId) {
    try {
        const user = await fetchJson(`${API_URL}/users/${userId}`);
        return Object.keys(user).length ? user : null;
    } catch {
        return null;
    }
}

function saveTodos(userId, todos) {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(todos));
}

async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Помилка сервера: ${response.status}`);
    return response.json();
}

function setLoading(message) {
    const state = el("div", "state");
    state.append(el("p", "", message));
    app.replaceChildren(state);
}

function renderError(title, error) {
    const state = el("div", "state error");
    const retry = createButton("Спробувати ще раз", "button");
    retry.addEventListener("click", renderRoute);
    state.append(el("h2", "", title), el("p", "", errorMessage(error)), retry);
    app.replaceChildren(state);
}

function renderNotFound() {
    const state = el("div", "state");
    const link = el("a", "back-link", "Перейти до користувачів");
    link.href = "/";
    link.dataset.link = "";
    state.append(
        el("h1", "", "Сторінку не знайдено"),
        el("p", "", "Перевірте адресу або поверніться на головну сторінку."),
        link
    );
    app.replaceChildren(state);
}

function createPageHeading(title, description) {
    const heading = el("div", "page-heading");
    heading.append(el("h1", "", title), el("p", "", description));
    return heading;
}

function createButton(text, className, action) {
    const button = el("button", className, text);
    button.type = "button";
    if (action) button.dataset.action = action;
    return button;
}

function el(tagName, className = "", text = "") {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
}

function showFieldError(field, message) {
    field.setCustomValidity(message);
    field.reportValidity();
    field.addEventListener("input", () => field.setCustomValidity(""), { once: true });
}

function closeTodoForm() {
    modalRoot.replaceChildren();
    document.body.style.overflow = "";
}

function setBusy(buttons, isBusy) {
    buttons.forEach((button) => {
        button.disabled = isBusy;
    });
}

function errorMessage(error) {
    return error instanceof Error ? error.message : "Сталася невідома помилка.";
}

function delay(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
