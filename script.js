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
      <a class="order-btn" href="https://wa.me/${phone}?text=${message}" target="_blank">اطلب الان</a>
    `;
        box.querySelector(".details-btn").addEventListener("click", function () {
      location.hash = product.id;
    });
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

function applyFilters() {
  const text = searchInput.value.trim();
  const filtered = products.filter(function (product) {
    const matchesText = product.name.includes(text);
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

  const order = document.createElement("a");
  order.className = "order-btn";
  order.textContent = "اطلب الان";
  order.target = "_blank";
  order.href = "https://wa.me/" + phone + "?text=" + encodeURIComponent("اريد طلب: " + product.name);
  modalContent.appendChild(order);

  const share = document.createElement("a");
  share.className = "share-btn";
  share.textContent = "شارك المنتج";
  share.target = "_blank";
  const pageLink = location.origin + location.pathname + "#" + product.id;
  share.href = "https://wa.me/?text=" + encodeURIComponent(product.name + "\n" + pageLink);
  modalContent.appendChild(share);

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