const DB_URL =
  "https://myfactorysystem-default-rtdb.europe-west1.firebasedatabase.app/.json";

let stock = JSON.parse(localStorage.getItem("f_stk_v10")) || {};
let logs = JSON.parse(localStorage.getItem("f_lgs_v10")) || [];
let settings = JSON.parse(localStorage.getItem("f_settings_v10")) || {
  name: "مصنع النموذج",
  logo: "bright.jpeg",
};
if (!settings.logo) settings.logo = "bright.jpeg";
let passwords = JSON.parse(localStorage.getItem("f_pass_v10")) || {
  admin: "admin123",
  staff: "123",
  client_passwords: {},
};
let currentUser = null;
let cart = [];

async function syncToCloud() {
  const indicator = document.getElementById("cloudIndicator");
  if (indicator) {
    indicator.innerText = "🔄 جاري المزامنة...";
    indicator.style.color = "#f39c12";
  }
  try {
    await fetch(DB_URL, {
      method: "PUT",
      body: JSON.stringify({ stock, logs, settings, passwords }),
    });
    if (indicator) {
      indicator.innerText = "● سحابة متصلة";
      indicator.style.color = "#2ecc71";
    }
    document.getElementById("lastSync").innerText =
      "آخر مزامنة: " + new Date().toLocaleTimeString();
  } catch (e) {
    if (indicator) {
      indicator.innerText = "○ خطأ اتصال";
      indicator.style.color = "red";
    }
  }
}

async function loadFromCloud() {
  try {
    const res = await fetch(DB_URL);
    const data = await res.json();
    if (data) {
      stock = data.stock || {};
      logs = data.logs || [];
      settings = data.settings || settings;
      passwords = data.passwords || passwords;
      if (!passwords.client_passwords) passwords.client_passwords = {};
      saveLocally();
      render();
      return true;
    }
  } catch (e) {
    console.error("Cloud Load Error");
  }
  return false;
}

function saveLocally() {
  localStorage.setItem("f_stk_v10", JSON.stringify(stock));
  localStorage.setItem("f_lgs_v10", JSON.stringify(logs));
  localStorage.setItem("f_settings_v10", JSON.stringify(settings));
  localStorage.setItem("f_pass_v10", JSON.stringify(passwords));
}

function switchTab(tab) {
  document.getElementById("salesSide").style.display =
    tab === "sales" ? "block" : "none";
  document.getElementById("salesTable").style.display =
    tab === "sales" ? "block" : "none";
  document.getElementById("factorySide").style.display =
    tab === "factory" ? "block" : "none";
  document.getElementById("factoryTable").style.display =
    tab === "factory" ? "block" : "none";
  document
    .getElementById("tab1")
    .classList.toggle("active", tab === "sales");
  document
    .getElementById("tab2")
    .classList.toggle("active", tab === "factory");
}

async function login() {
  let u = document.getElementById("userInp").value,
    p = document.getElementById("passInp").value;
  await loadFromCloud();
  if (u === "admin" && p === passwords.admin) currentUser = "admin";
  else if (u === "user" && p === passwords.staff) currentUser = "staff";
  else if (
    passwords.client_passwords &&
    passwords.client_passwords[u] === p
  )
    ((currentUser = "staff"),
      (document.getElementById("accName").value = u));
  else return alert("بيانات خاطئة");
  document.getElementById("loginOverlay").style.display = "none";
  document.getElementById("mainApp").style.display = "block";
  if (currentUser === "admin")
    document
      .querySelectorAll(".admin-only")
      .forEach(
        (el) =>
          (el.style.display =
            el.tagName === "DIV" ? "block" : "table-cell"),
      );
  document.getElementById("roleTag").innerText =
    currentUser === "admin" ? "المدير" : "الموظف/العميل";
  if (settings.logo)
    document.getElementById("logoPreview").src = settings.logo;
  render();
}

function render() {
  document.getElementById("facName").value = settings.name;
  const iList = document.getElementById("itemsList");
  iList.innerHTML = "";
  const cList = document.getElementById("clientsList");
  cList.innerHTML = "";
  const sel = document.getElementById("itemSel");
  sel.innerHTML = '<option value="">اختر صنفاً</option>';
  const stBody = document.querySelector("#stockTableBody");
  stBody.innerHTML = "";

  for (let x in stock) {
    iList.innerHTML += `<option value="${x}">`;
    sel.innerHTML += `<option value="${x}">${x}</option>`;
    stBody.innerHTML += `<tr class="clickable-row" onclick="startEditStock('${x}')" style="cursor:pointer"><td>${x}</td><td><b>${stock[x].q}</b></td>${currentUser === "admin" ? `<td>${stock[x].c}</td><td><button onclick="event.stopPropagation(); delItem('${x}')" style="background:red; padding:2px 8px">🗑️</button></td>` : ""}</tr>`;
  }

  let tempBalMap = {};
  logs.forEach((l) => {
    if (!tempBalMap.hasOwnProperty(l.name)) {
      tempBalMap[l.name] = 0;
      cList.innerHTML += `<option value="${l.name}">`;
    }
  });

  const qSearch = document.getElementById("search").value.toLowerCase();
  const tbody = document.getElementById("logsBody");
  tbody.innerHTML = "";
  let tSales = 0,
    tProf = 0,
    tExp = 0,
    tRec = 0,
    globalDebt = 0;

  logs.forEach((l) => {
    // Balances include pending and accepted status for all types except 'صرف' (expenses)
    if (!l.type.includes("صرف")) {
      tempBalMap[l.name] =
        (tempBalMap[l.name] || 0) +
        (parseFloat(l.debit) || 0) -
        (parseFloat(l.credit) || 0);
    }
    
    if (l.status === "مقبول") {
      if (l.type.includes("بيع")) tSales += parseFloat(l.debit) || 0;
      tProf += l.profit || 0;
      tExp += l.expense || 0;
      tRec += l.received || 0;
    }
  });

  for (let n in tempBalMap)
    if (tempBalMap[n] > 0.5) globalDebt += tempBalMap[n];

  logs.forEach((l, index) => {
    let matchesSearch =
      !qSearch ||
      l.name.toLowerCase().includes(qSearch) ||
      l.type.toLowerCase().includes(qSearch);
    if (qSearch === "debt_only") matchesSearch = tempBalMap[l.name] > 0.5;

    if (matchesSearch) {
      let badgeClass =
        l.status === "مقبول" ? "badge-success" : "badge-warning";
      let currentStatus = l.status || "قيد الانتظار";

      tbody.innerHTML += `<tr>
              <td>${l.date.split(",")[0]}</td>
              <td class="font-bold text-primary">${l.type}</td>
              <td>${l.item || "-"}</td>
              <td><span class="clickable-name" onclick="filterByName('${l.name}')">${l.name}</span></td>
              <td style="color:var(--secondary); font-weight:700">${l.debit || "-"}</td>
              <td style="color:var(--success); font-weight:700">${l.credit || "-"}</td>
              <td><span class="badge ${badgeClass}">${currentStatus}</span></td>
              <td style="display:flex; gap:5px; justify-content:center;">
                  ${currentUser === "admin" && currentStatus === "قيد الانتظار" ? `<button class="btn-action btn-success" onclick="approveOrder(${index})">✅</button>` : ""}
                  <button class="btn-action btn-outline" onclick="printInvoice(${l.id})">📄</button>
                  ${currentUser === "admin" ? `<button class="btn-action btn-warning" onclick="startEditLog(${index})">✏️</button>` : ""}
                  <button class="btn-action btn-danger" onclick="deleteLog(${index})">🗑️</button>
              </td>
          </tr>`;
    }
  });
  if (currentUser === "admin") {
    const sSales = document.getElementById("s_sales");
    const sExpenses = document.getElementById("s_expenses");
    const sReceived = document.getElementById("s_received");
    const sDebts = document.getElementById("s_debts");
    const sProfit = document.getElementById("s_profit");

    if (sSales) sSales.innerText = tSales.toFixed(2);
    if (sExpenses) sExpenses.innerText = tExp.toFixed(2);
    if (sReceived) sReceived.innerText = tRec.toFixed(2);
    if (sDebts) sDebts.innerText = globalDebt.toFixed(2);
    if (sProfit) sProfit.innerText = (tProf - tExp).toFixed(2);
  }
}

function addInvoice() {
  let name = document.getElementById("accName").value;
  let type = document.getElementById("accType").value;
  let item = document.getElementById("itemSel").value;
  let qty = parseInt(document.getElementById("accQty").value);
  let price = parseFloat(document.getElementById("accPrice").value);
  if (!name || (cart.length === 0 && (!item || isNaN(qty) || isNaN(price))))
    return alert("أكمل البيانات");
  let status = "قيد الانتظار";
  let total = qty * price;
  const transactionId = Date.now();
  const finalCart =
    cart.length > 0 ? cart : [{ item, qty, price, total }];

  const editIdx = parseInt(document.getElementById("editIndex").value);
  if (editIdx > -1) {
    // Handling Edit
    logs[editIdx].name = name;
    logs[editIdx].type = "حركة " + type;
    logs[editIdx].item = item;
    logs[editIdx].qty = item.includes("سند") ? 1 : qty;
    logs[editIdx].price = price;
    logs[editIdx].debit = type === "بيع" ? total : 0;
    logs[editIdx].credit = type === "شراء" ? total : 0;
    // Note: status remains unchanged or requires manual approval again? 
    // Usually editing resets it or we keep it. Let's keep it for now.
  } else {
    finalCart.forEach((cItem) => {
      logs.push({
        id: transactionId,
        date: new Date().toLocaleString("en-GB"),
        name,
        type: "حركة " + type,
        item: cItem.item,
        qty: cItem.item.includes("سند") ? 1 : cItem.qty,
        price: cItem.price,
        debit: type === "بيع" ? cItem.total : 0,
        credit: type === "شراء" ? cItem.total : 0,
        status: status,
      });
    });
  }

  cart = [];
  const cartArea = document.getElementById("cartArea");
  if (cartArea) cartArea.style.display = "none";
  cancelEdit();
  save();
}

function addItemToCart() {
  let item = document.getElementById("itemSel").value;
  let qty = parseInt(document.getElementById("accQty").value);
  let price = parseFloat(document.getElementById("accPrice").value);
  if (!item || isNaN(qty) || isNaN(price))
    return alert("أكمل بيانات الصنف");

  cart.push({ item, qty, price, total: qty * price });
  renderCart();
  document.getElementById("accQty").value = "";
  document.getElementById("accPrice").value = "";
}

function renderCart() {
  const area = document.getElementById("cartArea");
  const list = document.getElementById("cartList");
  const totalDiv = document.getElementById("cartTotal");

  if (!area || !list || !totalDiv) return;

  if (cart.length === 0) {
    area.style.display = "none";
    return;
  }

  area.style.display = "block";
  list.innerHTML = "";
  let total = 0;
  cart.forEach((item, index) => {
    total += item.total;
    list.innerHTML += `<li style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding:2px 0;">
      <span>${item.item} (${item.qty} × ${item.price}) = ${item.total.toFixed(2)}</span>
      <button onclick="removeFromCart(${index})" style="background:red; width:auto; padding:2px 5px; font-size:10px;">✕</button>
    </li>`;
  });
  totalDiv.innerText = "إجمالي القائمة: " + total.toFixed(2);
}

function removeFromCart(index) {
  cart.splice(index, 1);
  renderCart();
}

function approveOrder(index) {
  if (currentUser !== "admin") return alert("صلاحية المدير فقط");
  let l = logs[index];
  if (l.status === "مقبول") return;
  if (l.type.includes("بيع")) {
    if (!stock[l.item] || stock[l.item].q < l.qty)
      return alert("المخزن لا يكفي لقبول الطلب");
    stock[l.item].q -= l.qty;
    let cost = stock[l.item]?.c || 0;
    l.profit = l.debit - l.qty * cost;
  } else if (l.type.includes("شراء")) {
    if (!stock[l.item]) stock[l.item] = { q: 0, c: l.price };
    stock[l.item].q += l.qty;
    l.profit = 0;
  }
  l.status = "مقبول";
  alert("تم قبول العملية وتحديث المخزن بنجاح");
  save();
}

function startEditLog(index) {
  let l = logs[index];
  document.getElementById("editIndex").value = index;
  document.getElementById("accName").value = l.name;
  document.getElementById("accType").value = l.type.includes("بيع") ? "بيع" : "شراء";
  document.getElementById("itemSel").value = l.item;
  document.getElementById("accQty").value = l.qty;
  document.getElementById("accPrice").value = l.price;
  document.getElementById("formTitle").innerText = "✏️ تعديل حركة";
  document.getElementById("mainActionBtn").innerText = "حفظ التعديلات";
  document.getElementById("cancelEditBtn").style.display = "block";
  switchTab('sales');
}

function save() {
  saveLocally();
  syncToCloud();
  render();
}

function deleteLog(index) {
  if (confirm("حذف؟")) {
    let l = logs[index];
    if (l.status === "مقبول") {
      if (l.type.includes("بيع") && stock[l.item])
        stock[l.item].q += l.qty;
      if (l.type.includes("شراء") && stock[l.item])
        stock[l.item].q -= l.qty;
    }
    logs.splice(index, 1);
    save();
  }
}

function addVoucher(v) {
  let n = document.getElementById("v_name").value,
    a = parseFloat(document.getElementById("v_amount").value),
    r = document.getElementById("v_reason").value;
  if (!n || isNaN(a)) return;
  logs.push({
    id: Date.now(),
    date: new Date().toLocaleString("en-GB"),
    name: n,
    type: "سند " + v,
    item: r || "سند " + v,
    debit: v === "صرف" ? a : 0,
    credit: v === "قبض" ? a : 0,
    received: v === "قبض" ? a : -a,
    expense: v === "صرف" ? a : 0,
    status: "مقبول",
  });
  document.getElementById("v_amount").value = "";
  document.getElementById("v_reason").value = "";
  save();
}

function addOpeningBalance() {
  let n = document.getElementById("start_name").value,
    a = parseFloat(document.getElementById("start_amount").value);
  if (!n || isNaN(a)) return;
  logs.push({
    id: Date.now(),
    date: new Date().toLocaleString("en-GB"),
    name: n,
    type: "رصيد افتتاحي",
    debit: a,
    credit: 0,
    status: "مقبول",
  });
  save();
}

function logout() {
  location.reload();
}

function cancelEdit() {
  const editIndex = document.getElementById("editIndex");
  const accName = document.getElementById("accName");
  const accQty = document.getElementById("accQty");
  const accPrice = document.getElementById("accPrice");
  const formTitle = document.getElementById("formTitle");
  const mainActionBtn = document.getElementById("mainActionBtn");
  const cancelEditBtn = document.getElementById("cancelEditBtn");

  if (editIndex) editIndex.value = "-1";
  if (accName) accName.value = "";
  if (accQty) accQty.value = "";
  if (accPrice) accPrice.value = "";
  if (formTitle) formTitle.innerText = "📝 حركة بيع / شراء";
  if (mainActionBtn) mainActionBtn.innerText = "إصدار الحركة";
  if (cancelEditBtn) cancelEditBtn.style.display = "none";
}

function saveSettings() {
  const facName = document.getElementById("facName");
  if (facName) settings.name = facName.value;
  saveLocally();
  syncToCloud();
}

function setGlobalSearch(v) {
  const search = document.getElementById("search");
  if (search) search.value = v;
  render();
}

function filterByName(n) {
  setGlobalSearch(n);
}

function addStock() {
  let n = document.getElementById("st_name").value,
    q = parseInt(document.getElementById("st_qty").value),
    c = parseFloat(document.getElementById("st_cost").value);
  if (!n || isNaN(q)) return;

  const mode = document.getElementById("st_mode").value;

  if (mode === "edit") {
    stock[n] = { q: q, c: isNaN(c) ? (stock[n]?.c || 0) : c };
    alert("تم تحديث المخزون بقيمة نهائية");
    resetStockForm();
  } else {
    if (stock[n]) {
      stock[n].q += q;
      if (!isNaN(c) && c > 0) stock[n].c = c;
    } else {
      stock[n] = { q: q, c: c || 0 };
    }
    alert("تمت إضافة الكمية للمخزن");
  }
  save();
}

function startEditStock(name) {
  if (currentUser !== "admin") return;
  const item = stock[name];
  if (!item) return;

  document.getElementById("st_name").value = name;
  document.getElementById("st_qty").value = item.q;
  document.getElementById("st_cost").value = item.c;
  document.getElementById("st_mode").value = "edit";

  const btn = document.getElementById("st_save_btn");
  if (btn) {
    btn.innerText = "💾 حفظ التعديل النهائي";
    btn.classList.replace("btn-success", "btn-warning");
  }
  
  if (!document.getElementById("st_cancel_btn")) {
    const cancelBtn = document.createElement("button");
    cancelBtn.id = "st_cancel_btn";
    cancelBtn.innerText = "✖️ إلغاء / إضافة جديد";
    cancelBtn.className = "btn-outline";
    cancelBtn.style.marginTop = "5px";
    cancelBtn.onclick = resetStockForm;
    btn.parentNode.appendChild(cancelBtn);
  }

  switchTab('factory');
  document.getElementById("st_name").focus();
}

function resetStockForm() {
  document.getElementById("st_name").value = "";
  document.getElementById("st_qty").value = "";
  document.getElementById("st_cost").value = "";
  document.getElementById("st_mode").value = "add";
  
  const btn = document.getElementById("st_save_btn");
  if (btn) {
    btn.innerText = "📦 إضافة للكمية الحالية";
    btn.classList.replace("btn-warning", "btn-success");
  }
  const cancelBtn = document.getElementById("st_cancel_btn");
  if (cancelBtn) cancelBtn.remove();
}

function uploadLogo() {
  let file = document.getElementById("logoInp").files[0];
  if (!file) return;
  let reader = new FileReader();
  reader.onload = (e) => {
    settings.logo = e.target.result;
    const logoPreview = document.getElementById("logoPreview");
    if (logoPreview) logoPreview.src = settings.logo;
    saveSettings();
  };
  reader.readAsDataURL(file);
}

function delItem(x) {
  if (confirm("حذف الصنف من المخزن؟")) {
    delete stock[x];
    save();
  }
}

function printInvoice(id) {
  let items = logs.filter((x) => x.id === id);
  if (items.length === 0) return;
  let l = items[0];
  const pFacName = document.getElementById("p_facName");
  const pReportType = document.getElementById("p_reportType");
  const pLogo = document.getElementById("p_logo");
  const pDetails = document.getElementById("p_details");
  const pTable = document.getElementById("p_table");
  const pFooter = document.getElementById("p_footer");

  if (pFacName) pFacName.innerText = settings.name;
  if (pReportType) pReportType.innerText = "فاتورة - " + (l.status || "قيد الانتظار");
  if (pLogo) pLogo.src = settings.logo || "";
  if (pDetails) pDetails.innerHTML = `<b>التاريخ:</b> ${l.date}<br><b>العميل:</b> ${l.name}`;

  let rows = "";
  let total = 0;
  items.forEach((item) => {
    let rowTotal = parseFloat(item.debit) || parseFloat(item.credit);
    total += rowTotal;
    rows += `<tr><td>${item.item || item.type}</td><td>${item.qty || 1}</td><td>${item.price || rowTotal}</td><td>${rowTotal.toFixed(2)}</td></tr>`;
  });

  if (pTable) pTable.innerHTML = `<thead><tr><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody>`;
  if (pFooter) pFooter.innerHTML = `<h2>الإجمالي: ${total.toFixed(2)}</h2>`;
  window.print();
}

function printAdvancedReport(type) {
  const from = document.getElementById("rep_from").value;
  const to = document.getElementById("rep_to").value;
  
  const filterLogs = logs.filter(l => {
    if (!l.date) return false;
    // Format is "DD/MM/YYYY, HH:MM:SS"
    const parts = l.date.split(",")[0].split("/");
    const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
    if (from && d < new Date(from)) return false;
    if (to && d > new Date(to)) return false;
    return true;
  });

  const pFacName = document.getElementById("p_facName");
  const pLogo = document.getElementById("p_logo");
  const pReportType = document.getElementById("p_reportType");
  const pDetails = document.getElementById("p_details");
  const pTable = document.getElementById("p_table");
  const pFooter = document.getElementById("p_footer");

  if (pFacName) pFacName.innerText = settings.name;
  if (pLogo) pLogo.src = settings.logo || "";
  if (pDetails) pDetails.innerHTML = `تاريخ الاستخراج: ${new Date().toLocaleDateString("ar-LY")}<br>الفترة: ${from || "من البداية"} إلى ${to || "اليوم"}`;

  let html = "";
  let footerHtml = "";

  if (type === 'general') {
    pReportType.innerText = "تقرير الأرباح والخسائر العام";
    let totalSales = 0, totalCosts = 0, totalExpenses = 0;
    filterLogs.forEach(l => {
      if (l.status === "مقبول") {
        if (l.type.includes("بيع")) {
          totalSales += parseFloat(l.debit) || 0;
          // Calculate cost based on current stock cost if profit not recorded
          let costPerUnit = stock[l.item]?.c || 0;
          totalCosts += (l.qty || 0) * costPerUnit;
        }
        totalExpenses += parseFloat(l.expense) || 0;
      }
    });
    const netProfit = totalSales - totalCosts - totalExpenses;
    html = `<thead><tr><th>البيان</th><th>المبلغ</th></tr></thead><tbody>
      <tr><td>إجمالي المبيعات</td><td style="color:green">+ ${totalSales.toFixed(2)}</td></tr>
      <tr><td>إجمالي تكاليف البضاعة (التقديرية)</td><td style="color:orange">- ${totalCosts.toFixed(2)}</td></tr>
      <tr><td>إجمالي المصاريف التشغيلية</td><td style="color:red">- ${totalExpenses.toFixed(2)}</td></tr>
    </tbody>`;
    footerHtml = `<h2 style="color:${netProfit >= 0 ? 'green' : 'red'}">صافي الربح/الخسارة: ${netProfit.toFixed(2)}</h2>`;

  } else if (type === 'debt') {
    pReportType.innerText = "تقرير الديون والأرصدة";
    let balances = {};
    filterLogs.forEach((l) => {
      if (!balances[l.name]) balances[l.name] = 0;
      if (!l.type.includes("صرف")) {
        balances[l.name] +=
          (parseFloat(l.debit) || 0) - (parseFloat(l.credit) || 0);
      }
    });
    html = `<thead><tr><th>الطرف</th><th>الرصيد</th><th>التصنيف</th></tr></thead><tbody>`;
    let totalUs = 0, totalThem = 0;
    for (let n in balances) {
      if (Math.abs(balances[n]) < 0.1) continue;
      const isUs = balances[n] > 0;
      if (isUs) totalUs += balances[n]; else totalThem += Math.abs(balances[n]);
      html += `<tr><td>${n}</td><td>${Math.abs(balances[n]).toFixed(2)}</td><td>${isUs ? 'ديون لنا' : 'ديون علينا'}</td></tr>`;
    }
    html += `</tbody>`;
    footerHtml = `<div>إجمالي ديون العملاء لنا: ${totalUs.toFixed(2)}</div><div>إجمالي مستحقات الموردين علينا: ${totalThem.toFixed(2)}</div>`;

  } else if (type === 'expenses') {
    pReportType.innerText = "تقرير المصاريف التفصيلي";
    html = `<thead><tr><th>التاريخ</th><th>التصنيف/البيان</th><th>المبلغ</th></tr></thead><tbody>`;
    let totalExp = 0;
    filterLogs.filter(l => (parseFloat(l.expense) || 0) > 0).forEach(l => {
      totalExp += parseFloat(l.expense);
      html += `<tr><td>${l.date.split(",")[0]}</td><td>${l.item || l.type}</td><td>${parseFloat(l.expense).toFixed(2)}</td></tr>`;
    });
    html += `</tbody>`;
    footerHtml = `<h2>إجمالي المصاريف: ${totalExp.toFixed(2)}</h2>`;

  } else if (type === 'sales') {
    pReportType.innerText = "تقرير المبيعات والارباح التفصيلي";
    html = `<thead><tr><th>التاريخ</th><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th><th>الربح التقديري</th></tr></thead><tbody>`;
    let totalSales = 0, totalProf = 0;
    filterLogs.filter(l => l.type.includes("بيع") && l.status === "مقبول").forEach(l => {
      totalSales += parseFloat(l.debit);
      let costPerUnit = stock[l.item]?.c || 0;
      let profit = (parseFloat(l.debit) || 0) - ((l.qty || 0) * costPerUnit);
      totalProf += profit;
      html += `<tr><td>${l.date.split(",")[0]}</td><td>${l.item}</td><td>${l.qty}</td><td>${l.price}</td><td>${l.debit}</td><td style="color:green">${profit.toFixed(2)}</td></tr>`;
    });
    html += `</tbody>`;
    footerHtml = `<h2>إجمالي المبيعات: ${totalSales.toFixed(2)} | إجمالي الأرباح: ${totalProf.toFixed(2)}</h2>`;
  }

  if (pTable) pTable.innerHTML = html;
  if (pFooter) pFooter.innerHTML = footerHtml;
  window.print();
}

function printStatement(mode) {
  const searchElement = document.getElementById("search");
  const searchVal = searchElement ? searchElement.value.trim() : "";
  if (mode === "detailed" && !searchVal)
    return alert("يرجى اختيار عميل أو البحث عن اسم لطباعة كشف تفصيلي");

  const pFacName = document.getElementById("p_facName");
  const pLogo = document.getElementById("p_logo");
  const pReportType = document.getElementById("p_reportType");
  const pDetails = document.getElementById("p_details");
  const pTable = document.getElementById("p_table");
  const pFooter = document.getElementById("p_footer");

  if (pFacName) pFacName.innerText = settings.name;
  if (pLogo) pLogo.src = settings.logo || "";
  if (pReportType) pReportType.innerText = mode === "detailed" ? `كشف حساب تفصيلي: ${searchVal}` : "كشف الحساب العام لجميع العملاء";
  if (pDetails) pDetails.innerHTML = `تاريخ الاستخراج: ${new Date().toLocaleDateString("ar-LY")}`;

  let html = "";
  if (mode === "detailed") {
    html = `<thead><tr><th>التاريخ</th><th>البيان</th><th>مدين (+)</th><th>دائن (-)</th><th>الرصيد</th></tr></thead><tbody>`;
    let runningBalance = 0;
    logs
      .filter((l) => l.name.includes(searchVal))
      .forEach((l) => {
        if (!l.type.includes("صرف")) {
          runningBalance +=
            (parseFloat(l.debit) || 0) - (parseFloat(l.credit) || 0);
        }
        html += `<tr>
              <td>${l.date.split(",")[0]}</td>
              <td>${l.item || l.type}</td>
              <td style="color:red">${l.debit || "-"}</td>
              <td style="color:green">${l.credit || "-"}</td>
              <td style="font-weight:bold">${!l.type.includes("صرف") ? runningBalance.toFixed(2) : "مصروف"} ${l.status !== "مقبول" ? "(معلق)" : ""}</td>
          </tr>`;
      });
    html += `</tbody>`;
    if (pFooter) pFooter.innerHTML = `<h2>صافي الرصيد الحالي: ${runningBalance.toFixed(2)}</h2>`;
  } else {
    html = `<thead><tr><th>الاسم</th><th>إجمالي مدين</th><th>إجمالي دائن</th><th>الرصيد النهائي</th></tr></thead><tbody>`;
    let balances = {};
    logs.forEach((l) => {
      if (!balances[l.name]) balances[l.name] = { d: 0, c: 0 };
      if (!l.type.includes("صرف")) {
        balances[l.name].d += parseFloat(l.debit) || 0;
        balances[l.name].c += parseFloat(l.credit) || 0;
      }
    });
    let totalAll = 0;
    for (let name in balances) {
      let bal = balances[name].d - balances[name].c;
      if (Math.abs(bal) < 0.1) continue;
      totalAll += bal;
      html += `<tr><td>${name}</td><td>${balances[name].d.toFixed(2)}</td><td>${balances[name].c.toFixed(2)}</td><td style="font-weight:bold">${bal.toFixed(2)}</td></tr>`;
    }
    html += `</tbody>`;
    if (pFooter) pFooter.innerHTML = `<h2>إجمالي ديون العملاء: ${totalAll.toFixed(2)}</h2>`;
  }
  if (pTable) pTable.innerHTML = html;
  window.print();
}

function updatePassword(role) {
  if (role === "admin") {
    const newAdminPass = document.getElementById("newAdminPass");
    let newPass = newAdminPass ? newAdminPass.value : "";
    if (!newPass) return alert("يرجى إدخال كلمة المرور الجديدة للمدير");
    passwords.admin = newPass;
    alert("تم تحديث كلمة مرور المدير بنجاح");
    if (newAdminPass) newAdminPass.value = "";
  } else if (role === "staff") {
    const accNameElement = document.getElementById("accName");
    const newStaffPassElement = document.getElementById("newStaffPass");
    let targetUser = accNameElement ? accNameElement.value : "";
    let newPass = newStaffPassElement ? newStaffPassElement.value : "";

    if (!newPass) return alert("يرجى إدخال كلمة المرور الجديدة");

    if (targetUser && targetUser !== "") {
      if (!passwords.client_passwords) passwords.client_passwords = {};
      passwords.client_passwords[targetUser] = newPass;
      alert(`تم تحديث كلمة مرور العميل: ${targetUser}`);
    } else {
      passwords.staff = newPass;
      alert("تم تحديث كلمة مرور الموظف العامة بنجاح");
    }
    if (newStaffPassElement) newStaffPassElement.value = "";
  }
  save();
}

window.onload = async () => {
  const cloudOk = await loadFromCloud();
  const cloudStatus = document.getElementById("cloudStatus");
  if (cloudStatus) {
    cloudStatus.innerText = cloudOk
      ? "تم تحديث البيانات من السحابة بنجاح"
      : "تعذر الاتصال بالسحابة";
  }
};
