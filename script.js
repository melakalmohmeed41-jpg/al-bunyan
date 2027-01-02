console.log("Al-Bunyan website loaded");

const phone = "9647811138601"; // 9647811138601

let products = [];
const PAGE_SIZE = 20;
let visibleCount = PAGE_SIZE;
const API_URL = "https://al-bunyan-production.up.railway.app/api/products";

function loadProducts() {
  return fetch(API_URL, { signal: AbortSignal.timeout(5000) })
    .then(function (response) {
      if (!response.ok) {
        throw new Error("API error");
      }
      return response.json();
    })
    .then(function (data) {
      if (!Array.isArray(data)) {
        throw new Error("Bad data");
      }
      return data;
    })
    .catch(function () {
      return fetch("products.json").then(function (response) {
        return response.json();
      });
    });
}

loadProducts().then(function (data) {
  products = data.sort(function (a, b) {
    return (b.image ? 1 : 0) - (a.image ? 1 : 0);
  });
  renderProducts(products);
    showFromHash();

});
 function renderProducts(list) {
  const container = document.getElementById("products-container");
  container.innerHTML = "<h2>منتجاتنا</h2>";
    if (list.length === 0) {
    container.innerHTML += "<p class='no-results'>لا توجد منتجات مطابقة لبحثك</p>";
    return;
  }
    list.slice(0, visibleCount).forEach(function (product) {
    const box = document.createElement("div");
    box.className = "product";

    const message = encodeURIComponent("اريد طلب: " + product.name);
        const imageHtml = product.image
     ? `<img src="${product.image}" alt="${product.name}" onerror="this.remove()">`
      : "";

        box.innerHTML = `
      ${imageHtml}
      <h3>${product.name}</h3>
      <p>${product.description}</p>
      <p class="price">السعر ${product.price} دينار</p>
      <button class="details-btn" type="button">التفاصيل</button>
      <button class="cart-btn" type="button">أضف للسلة</button>
      <a class="order-btn" href="https://wa.me/${phone}?text=${message}" target="_blank">اطلب الان</a>
    `;
        box.querySelector(".details-btn").addEventListener("click", function () {
      location.hash = product.id;
    });
        box.querySelector(".cart-btn").addEventListener("click", function () {
      addToCart(product.id);
    });
    if (product.available === 0) {
  box.classList.add("unavailable");
  const cartBtn = box.querySelector(".cart-btn");
  cartBtn.textContent = "غير متوفر";
  cartBtn.disabled = true;
  box.querySelector(".order-btn").remove();
}
const orderLink = box.querySelector(".order-btn");
if (orderLink) {
  orderLink.addEventListener("click", function () {
    saveSingleOrder(product.id);
  });
}
    container.appendChild(box);
  });

  if (list.length > visibleCount) {
    const moreBtn = document.createElement("button");
    moreBtn.textContent = "عرض المزيد";
    moreBtn.className = "more-btn";
    moreBtn.addEventListener("click", function () {
      visibleCount += PAGE_SIZE;
      renderProducts(list);
    });
        container.appendChild(moreBtn);
  }
}

let selectedCategory = "الكل";

const searchInput = document.getElementById("search-input");
function normalizeText(value) {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

function applyFilters() {
  const text = searchInput.value.trim();
  const filtered = products.filter(function (product) {
  const name = normalizeText(product.name + " " + product.category);
const matchesText = normalizeText(text).split(" ").every(function (word) {
  return name.includes(word);
});
    const matchesCategory = selectedCategory === "الكل" || product.category === selectedCategory;
    return matchesText && matchesCategory;
  });
    visibleCount = PAGE_SIZE;
  renderProducts(filtered);
}

searchInput.addEventListener("input", applyFilters);
const categoryButtons = document.querySelectorAll("#categories button");

categoryButtons.forEach(function (btn) {
  btn.addEventListener("click", function () {
    selectedCategory = btn.dataset.category;
    categoryButtons.forEach(function (b) {
      b.classList.remove("active");
    });
    btn.classList.add("active");
    applyFilters();
  });
});

categoryButtons.forEach(function (b) {
  if (b.dataset.category === selectedCategory) {
    b.classList.add("active");
  }
});
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");

document.getElementById("products-container").addEventListener("click", function (e) {
  if (e.target.tagName === "IMG") {
    lightboxImg.src = e.target.src;
    lightbox.classList.add("open");
  }
});

lightbox.addEventListener("click", function () {
  lightbox.classList.remove("open");
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js");
  });
}
const productModal = document.getElementById("product-modal");
const modalContent = document.getElementById("modal-content");

function openProduct(id) {
  const product = products.find(function (p) {
    return String(p.id) === String(id);
  });
  if (!product) {
    return;
  }
  modalContent.innerHTML = "";

  if (product.image) {
    const img = document.createElement("img");
    img.src = product.image;
    img.alt = product.name;
    img.onerror = function () {
      img.remove();
    };
    modalContent.appendChild(img);
  }

  const title = document.createElement("h2");
  title.textContent = product.name;
  modalContent.appendChild(title);

  const desc = document.createElement("p");
  desc.textContent = product.description;
  modalContent.appendChild(desc);

  const price = document.createElement("p");
  price.className = "price";
  price.textContent = "السعر " + product.price + " دينار";
  modalContent.appendChild(price);
    const actions = document.createElement("div");
  actions.className = "modal-actions";

    const cartBtn = document.createElement("button");
  cartBtn.className = "cart-btn";
  cartBtn.type = "button";
  cartBtn.textContent = "أضف للسلة";
  cartBtn.addEventListener("click", function () {
    addToCart(product.id);
  });
  actions.appendChild(cartBtn);
  const share = document.createElement("a");
  share.className = "share-btn";
  share.textContent = "شارك المنتج";
  share.target = "_blank";
  const pageLink = location.origin + location.pathname + "#" + product.id;
  share.href = "https://wa.me/?text=" + encodeURIComponent(product.name + "\n" + pageLink);
  actions.appendChild(share);
  const order = document.createElement("a");
  order.className = "order-btn";
  order.textContent = "اطلب الان";
  order.target = "_blank";
  order.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent("اريد طلب: " + product.name);
  actions.appendChild(order);
  if (product.available === 0) {
  cartBtn.textContent = "غير متوفر";
  cartBtn.disabled = true;
  order.remove();
}
order.addEventListener("click", function () {
  saveSingleOrder(product.id);
});
  modalContent.appendChild(actions);
  productModal.classList.add("open");
}
function closeProduct() {
  productModal.classList.remove("open");
  if (location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
  }
}

function showFromHash() {
  const id = location.hash.slice(1);
  if (id) {
    openProduct(id);
  } else {
    productModal.classList.remove("open");
  }
}

window.addEventListener("hashchange", showFromHash);

document.getElementById("modal-close").addEventListener("click", closeProduct);

productModal.addEventListener("click", function (e) {
  if (e.target === productModal) {
    closeProduct();
  }
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    closeProduct();
  }
});
const CART_KEY = "al-bunyan-cart";
const CART_TIME_KEY = "al-bunyan-cart-time";
const CART_MAX_AGE = 12 * 60 * 60 * 1000;
let cart = loadCart();

function loadCart() {
  try {
    const time = Number(localStorage.getItem(CART_TIME_KEY));
if (Date.now() - time > CART_MAX_AGE) {
  return [];
}
    const saved = JSON.parse(localStorage.getItem(CART_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch (err) {
    return [];
  }
}

function saveCart() {
  try {
    const data = JSON.stringify(cart);
if (data !== localStorage.getItem(CART_KEY)) {
  localStorage.setItem(CART_KEY, data);
  localStorage.setItem(CART_TIME_KEY, String(Date.now()));
}
  } catch (err) {
    console.log("Cart not saved");
  }
}

function formatPrice(n) {
  return Number(n).toLocaleString("en-US");
}

function buildLines(cartItems, productList) {
  return cartItems
    .map(function (item) {
      const product = productList.find(function (p) {
        return String(p.id) === String(item.id) && p.available !== 0;
      });
      return product ? { product: product, qty: item.qty } : null;
    })
    .filter(function (line) {
      return line !== null;
    });
}

function buildOrderMessage(lines) {
  let total = 0;
  const rows = lines.map(function (line, i) {
    const sum = Number(line.product.price) * line.qty;
    total += sum;
    return (i + 1) + ") " + line.product.name + " × " + line.qty + " = " + formatPrice(sum) + " دينار";
  });
  return "اريد طلب:\n" + rows.join("\n") + "\nالاجمالي: " + formatPrice(total) + " دينار";
}

function addToCart(id) {
  const item = cart.find(function (i) {
    return String(i.id) === String(id);
  });
  if (item) {
    item.qty = Math.min(item.qty + 1, 99);
  } else {
    cart.push({ id: id, qty: 1 });
  }
  saveCart();
  renderCart();
}

function changeQty(id, delta) {
  const item = cart.find(function (i) {
    return String(i.id) === String(id);
  });
  if (!item) {
    return;
  }
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter(function (i) {
      return String(i.id) !== String(id);
    });
  } else if (item.qty > 99) {
    item.qty = 99;
  }
  saveCart();
  renderCart();
}

const cartToggle = document.getElementById("cart-toggle");
const cartCount = document.getElementById("cart-count");
const cartPanel = document.getElementById("cart-panel");
const cartItems = document.getElementById("cart-items");
const cartTotal = document.getElementById("cart-total");
const cartSend = document.getElementById("cart-send");
const cartClear = document.getElementById("cart-clear");

function renderCart() {
  if (products.length > 0) {
    cart = cart.filter(function (item) {
      return products.some(function (p) {
        return String(p.id) === String(item.id);
      });
    });
    saveCart();
  }
  const lines = buildLines(cart, products);
  cartCount.textContent = lines.reduce(function (n, line) {
    return n + line.qty;
  }, 0);
  cartItems.innerHTML = "";

  if (lines.length === 0) {
    cartItems.textContent = "السلة فاضية";
    cartTotal.textContent = "";
    cartSend.style.display = "none";
    cartClear.style.display = "none";
    return;
  }

  let total = 0;
  lines.forEach(function (line) {
    total += Number(line.product.price) * line.qty;

    const row = document.createElement("div");
    row.className = "cart-row";

    const name = document.createElement("span");
    name.className = "cart-name";
    name.textContent = line.product.name;

    const qtyBox = document.createElement("span");
    qtyBox.className = "cart-qty";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "−";
    minus.addEventListener("click", function () {
      changeQty(line.product.id, -1);
    });

    const qty = document.createElement("strong");
    qty.textContent = line.qty;

    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";
    plus.addEventListener("click", function () {
      changeQty(line.product.id, 1);
    });

    qtyBox.appendChild(minus);
    qtyBox.appendChild(qty);
    qtyBox.appendChild(plus);
    row.appendChild(name);
    row.appendChild(qtyBox);
    cartItems.appendChild(row);
  });

  cartTotal.textContent = "الاجمالي: " + formatPrice(total) + " دينار";
  cartSend.style.display = "";
  cartClear.style.display = "";
  cartSend.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent(buildOrderMessage(lines));
}
let lastSentOrder = "";

cartSend.addEventListener("click", function () {
  const items = cart.map(function (item) {
    return { id: item.id, qty: item.qty };
  });
  const body = JSON.stringify({ items: items });
  if (items.length === 0 || body === lastSentOrder) {
    return;
  }
  lastSentOrder = body;
  fetch(API_URL.replace("/api/products", "/api/orders"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body,
    keepalive: true
  }).catch(function () {
    lastSentOrder = "";
  });
});

function openCart() {
  renderCart();
  cartPanel.classList.add("open");
}

function closeCart() {
  cartPanel.classList.remove("open");
}

cartToggle.addEventListener("click", openCart);
document.getElementById("cart-close").addEventListener("click", closeCart);

cartPanel.addEventListener("click", function (e) {
  if (e.target === cartPanel) {
    closeCart();
  }
});

cartClear.addEventListener("click", function () {
  cart = [];
  saveCart();
  renderCart();
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    closeCart();
  }
});
const sentSingles = new Set();

function saveSingleOrder(id) {
  if (sentSingles.has(id)) {
    return;
  }
  sentSingles.add(id);
  fetch(API_URL.replace("/api/products", "/api/orders"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ id: id, qty: 1 }] }),
    keepalive: true
  }).catch(function () {
    sentSingles.delete(id);
  });
}
const requestLink = document.createElement("a");
requestLink.className = "request-btn";
requestLink.textContent = "🔍 ما لگيت طلبك؟\nراسلنا ونوفره إلك 💬";
requestLink.target = "_blank";
requestLink.href = "https://wa.me/" + phone;
requestLink.addEventListener("click", function () {
  const wanted = searchInput.value.trim();
  const text = "السلام عليكم، أدور على منتج ما لگيته بالمتجر: " + wanted;
  requestLink.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent(text);
});
document.querySelector("footer").before(requestLink);