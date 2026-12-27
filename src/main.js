import axios from "axios";
import "./style.css";

const api = axios.create({ baseURL: "http://localhost:3001" });
const app = document.querySelector("#app");
const state = { products: [], search: "", loading: true, error: "" };

const escapeHTML = (text = "") =>
  String(text).replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );

const price = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value);

function render() {
  app.innerHTML = `
    <main class="container">
      <header class="header">
        <div><p class="eyebrow">УПРАВЛЕНИЕ МАГАЗИНОМ</p><h1>Товары <span>${state.products.length}</span></h1></div>
        <button class="button primary" data-action="add">+ Добавить товар</button>
      </header>
      <label class="search">⌕ <input id="search" placeholder="Поиск по названию..." value="${escapeHTML(state.search)}"></label>
      <p class="message" id="message">${state.loading ? "Загрузка товаров..." : ""}</p>
      <section class="products" id="products"></section>
    </main>
    <div id="modal"></div>
    <div id="toast" role="status"></div>
  `;
  renderProducts();
}

function renderProducts() {
  const query = state.search.toLocaleLowerCase("ru");
  const products = state.products.filter((item) =>
    item.name.toLocaleLowerCase("ru").includes(query),
  );
  const target = document.querySelector("#products");
  const message = document.querySelector("#message");

  document.querySelector("h1 span").textContent = state.products.length;
  target.innerHTML = "";
  if (state.loading) {
    message.textContent = "Загрузка товаров...";
    return;
  }
  if (state.error) {
    message.innerHTML = `${escapeHTML(state.error)} <button class="button" data-action="retry">Повторить</button>`;
    return;
  }
  if (!state.products.length) {
    message.textContent = "Товаров пока нет. Добавьте первый товар.";
  } else if (!products.length) {
    message.textContent = "По вашему запросу ничего не найдено.";
  } else {
    message.textContent = "";
    target.innerHTML = products.map((item) => `
      <article class="product">
        <img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}">
        <div class="product-details">
          <h2>${escapeHTML(item.name)}</h2>
          <p>${escapeHTML(item.description)}</p>
          <strong>${price(Number(item.price))}</strong>
        </div>
        <div class="actions">
          <button class="button" data-action="edit" data-id="${escapeHTML(item.id)}">Изменить</button>
          <button class="button danger" data-action="delete" data-id="${escapeHTML(item.id)}">Удалить</button>
        </div>
      </article>
    `).join("");
  }
}

function openForm(product = {}) {
  const editing = product.id !== undefined;
  document.querySelector("#modal").innerHTML = `
    <div class="backdrop">
      <form class="form" id="product-form" data-id="${editing ? escapeHTML(product.id) : ""}">
        <h2>${editing ? "Редактировать товар" : "Новый товар"}</h2>
        <label>Название
          <input name="name" required minlength="2" maxlength="80" value="${escapeHTML(product.name)}">
        </label>
        <label>Цена, ₽
          <input name="price" type="number" min="0.01" step="0.01" required value="${escapeHTML(product.price)}">
        </label>
        <label>Описание
          <textarea name="description" required minlength="10" maxlength="300">${escapeHTML(product.description)}</textarea>
        </label>
        <label>Ссылка на изображение
          <input name="image" type="url" required placeholder="https://example.com/image.jpg" value="${escapeHTML(product.image)}">
        </label>
        <div class="form-actions">
          <button class="button" type="button" data-action="close">Отмена</button>
          <button class="button primary" type="submit">${editing ? "Сохранить" : "Добавить"}</button>
        </div>
      </form>
    </div>
  `;
  document.querySelector('[name="name"]').focus();
}

function validate(form, fields) {
  Object.keys(fields).forEach((name) => {
    form.elements[name].setCustomValidity("");
  });
  const errors = {
    name: fields.name.trim().length < 2 ? "Введите название (минимум 2 символа)." : "",
    price: Number(fields.price) <= 0 ? "Цена должна быть больше нуля." : "",
    description: fields.description.trim().length < 10
      ? "Введите описание (минимум 10 символов)." : "",
  };
  try {
    const url = new URL(fields.image.trim());
    if (!["http:", "https:"].includes(url.protocol)) throw new Error();
  } catch {
    errors.image = "Введите ссылку, начинающуюся с http:// или https://.";
  }

  Object.entries(errors).forEach(([name, error]) => {
    form.elements[name].setCustomValidity(error);
  });
  form.reportValidity();
  return Object.values(errors).every((error) => !error);
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.target;
  const fields = Object.fromEntries(new FormData(form));
  if (!validate(form, fields) || !form.checkValidity()) return;

  const product = {
    name: fields.name.trim(),
    price: Number(fields.price),
    description: fields.description.trim(),
    image: fields.image.trim(),
  };
  const id = form.dataset.id;
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;

  try {
    const { data } = id
      ? await api.patch(`/products/${encodeURIComponent(id)}`, product)
      : await api.post("/products", product);
    state.products = id
      ? state.products.map((item) => String(item.id) === String(id) ? data : item)
      : [data, ...state.products];
    document.querySelector("#modal").innerHTML = "";
    render();
    showToast(id ? "Изменения сохранены" : "Товар добавлен");
  } catch {
    button.disabled = false;
    showToast("Не удалось сохранить. Проверьте, запущен ли JSON Server.", true);
  }
}

async function deleteProduct(id) {
  const product = state.products.find((item) => String(item.id) === String(id));
  if (!product || !confirm(`Удалить «${product.name}»?`)) return;

  try {
    await api.delete(`/products/${encodeURIComponent(id)}`);
    state.products = state.products.filter((item) => String(item.id) !== String(id));
    renderProducts();
    showToast("Товар удалён");
  } catch {
    showToast("Не удалось удалить товар. Проверьте соединение с сервером.", true);
  }
}

function showToast(text, error = false) {
  const toast = document.querySelector("#toast");
  toast.textContent = text;
  toast.className = error ? "error" : "success";
  setTimeout(() => { toast.textContent = ""; }, 3000);
}

async function loadProducts() {
  state.loading = true;
  state.error = "";
  renderProducts();
  try {
    const { data } = await api.get("/products");
    state.products = data;
  } catch {
    state.error = "Не удалось загрузить товары. Проверьте, запущен ли JSON Server.";
  } finally {
    state.loading = false;
    renderProducts();
  }
}

app.addEventListener("input", (event) => {
  if (event.target.id === "search") {
    state.search = event.target.value;
    renderProducts();
  }
});

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const product = state.products.find((item) => String(item.id) === button.dataset.id);
  if (button.dataset.action === "add") openForm();
  if (button.dataset.action === "edit" && product) openForm(product);
  if (button.dataset.action === "delete") deleteProduct(button.dataset.id);
  if (button.dataset.action === "close") document.querySelector("#modal").innerHTML = "";
  if (button.dataset.action === "retry") loadProducts();
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "product-form") saveProduct(event);
});

document.addEventListener("click", (event) => {
  if (event.target.classList.contains("backdrop")) {
    document.querySelector("#modal").innerHTML = "";
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") document.querySelector("#modal").innerHTML = "";
});

render();
loadProducts();
