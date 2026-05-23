const state = {
  panel: "overview",
  data: null
};

const elements = {
  stats: document.querySelector("#stats"),
  deadlineRadar: document.querySelector("#deadlineRadar"),
  forecastBoard: document.querySelector("#forecastBoard"),
  documentReadiness: document.querySelector("#documentReadiness"),
  opportunityList: document.querySelector("#opportunityList"),
  applicationList: document.querySelector("#applicationList"),
  taskList: document.querySelector("#taskList"),
  documentList: document.querySelector("#documentList"),
  spotlightTitle: document.querySelector("#spotlightTitle"),
  spotlightMeta: document.querySelector("#spotlightMeta"),
  spotlightGrid: document.querySelector("#spotlightGrid"),
  tabs: [...document.querySelectorAll("[data-panel-target]")],
  panels: [...document.querySelectorAll(".panel")],
  quickButtons: [...document.querySelectorAll("[data-open-panel]")],
  toast: document.querySelector("#toast"),
  opportunityForm: document.querySelector("#opportunityForm"),
  applicationForm: document.querySelector("#applicationForm"),
  taskForm: document.querySelector("#taskForm"),
  documentForm: document.querySelector("#documentForm"),
  applicationOpportunityId: document.querySelector("#applicationOpportunityId"),
  taskApplicationId: document.querySelector("#taskApplicationId"),
  documentApplicationId: document.querySelector("#documentApplicationId")
};

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.style.background = isError ? "#8b1e2d" : "#18344f";
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function currency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function badgeClass(value) {
  if (["Awarded", "Ready", "Done", "Likely"].includes(value)) return "pill good";
  if (["Review", "Drafting", "Qualified", "In Progress", "Medium", "Pending"].includes(value)) return "pill warn";
  if (["High", "Stretch", "Open"].includes(value)) return "pill alert";
  return "pill";
}

function recordCard(title, badge, rows, note = "") {
  return `
    <article class="record">
      <header>
        <div>
          <strong>${title}</strong>
        </div>
        <span class="${badgeClass(badge)}">${badge}</span>
      </header>
      ${rows.map((row) => `<div class="meta-row"><span>${row.label}</span><strong>${row.value}</strong></div>`).join("")}
      ${note ? `<small>${note}</small>` : ""}
    </article>
  `;
}

function renderStats() {
  const { stats } = state.data;
  const values = [
    ["Matched grants", stats.opportunities],
    ["Pipeline value", currency(stats.totalPipeline)],
    ["Next deadline", stats.nextDeadline || "None"],
    ["Ready docs", stats.readyDocs],
    ["Open tasks", stats.activeTasks],
    ["Likely awards", stats.likelyAwards]
  ];
  elements.stats.innerHTML = values.map(([label, value]) => `
    <article class="stat-card">
      <div class="value">${value}</div>
      <div class="label">${label}</div>
    </article>`).join("");
}

function renderSpotlight() {
  const application = state.data.spotlight.application;
  if (!application) {
    elements.spotlightTitle.textContent = "No active proposal";
    elements.spotlightMeta.textContent = "Create a proposal to populate the spotlight.";
    elements.spotlightGrid.innerHTML = "";
    return;
  }

  const opportunity = state.data.opportunities.find((item) => item.id === application.opportunity_id);
  elements.spotlightTitle.textContent = application.applicant_name;
  elements.spotlightMeta.textContent = `${opportunity ? opportunity.title : "Linked opportunity"} • ${application.stage}`;
  elements.spotlightGrid.innerHTML = [
    ["Forecast", application.forecast],
    ["Ask", currency(application.ask_amount)],
    ["Owner", application.owner || "Unassigned"]
  ].map(([label, value]) => `
    <div class="stack-item">
      <strong>${value}</strong>
      <span>${label}</span>
    </div>`).join("");
}

function renderOverview() {
  const opportunities = state.data.opportunities.slice().sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)));
  elements.deadlineRadar.innerHTML = opportunities.slice(0, 4).map((item) => `
    <div class="stack-item">
      <strong>${item.title}</strong>
      <span>${item.deadline} • ${currency(item.amount)}</span>
    </div>`).join("") || `<div class="stack-item">No deadlines yet.</div>`;

  elements.forecastBoard.innerHTML = state.data.applications.map((item) => `
    <div class="stack-item">
      <strong>${item.applicant_name}</strong>
      <span>${item.stage} • ${item.forecast} • ${currency(item.ask_amount)}</span>
    </div>`).join("") || `<div class="stack-item">No proposals yet.</div>`;

  elements.documentReadiness.innerHTML = state.data.documents.map((item) => `
    <div class="stack-item">
      <strong>${item.name}</strong>
      <span>${item.doc_type} • ${item.status}</span>
    </div>`).join("") || `<div class="stack-item">No document records yet.</div>`;
}

function renderLists() {
  elements.opportunityList.innerHTML = state.data.opportunities.map((item) => recordCard(
    item.title,
    item.status,
    [
      { label: "Funder", value: item.organization },
      { label: "Amount", value: currency(item.amount) },
      { label: "Deadline", value: item.deadline },
      { label: "Fit score", value: `${item.fit_score}%` }
    ],
    item.notes
  )).join("");

  elements.applicationList.innerHTML = state.data.applications.map((item) => {
    const opportunity = state.data.opportunities.find((row) => row.id === item.opportunity_id);
    return recordCard(
      item.applicant_name,
      item.stage,
      [
        { label: "Grant", value: opportunity ? opportunity.title : "Linked grant" },
        { label: "Ask", value: currency(item.ask_amount) },
        { label: "Owner", value: item.owner || "Unassigned" },
        { label: "Forecast", value: item.forecast }
      ],
      item.notes
    );
  }).join("");

  elements.taskList.innerHTML = state.data.tasks.map((item) => {
    const application = state.data.applications.find((row) => row.id === item.application_id);
    return recordCard(
      item.title,
      item.priority,
      [
        { label: "Proposal", value: application ? application.applicant_name : "Linked proposal" },
        { label: "Owner", value: item.owner || "Unassigned" },
        { label: "Due", value: item.due_date || "No date" },
        { label: "Status", value: item.status }
      ]
    );
  }).join("");

  elements.documentList.innerHTML = state.data.documents.map((item) => {
    const application = state.data.applications.find((row) => row.id === item.application_id);
    return recordCard(
      item.name,
      item.status,
      [
        { label: "Proposal", value: application ? application.applicant_name : "Linked proposal" },
        { label: "Type", value: item.doc_type },
        { label: "Location", value: item.location || "No path logged" }
      ],
      item.notes
    );
  }).join("");
}

function updateSelects() {
  const opportunityOptions = state.data.opportunities.map((item) => `<option value="${item.id}">${item.title}</option>`).join("");
  elements.applicationOpportunityId.innerHTML = opportunityOptions;

  const applicationOptions = state.data.applications.map((item) => `<option value="${item.id}">${item.applicant_name}</option>`).join("");
  elements.taskApplicationId.innerHTML = applicationOptions;
  elements.documentApplicationId.innerHTML = applicationOptions;
}

function setPanel(panel) {
  state.panel = panel;
  elements.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.panelTarget === panel));
  elements.panels.forEach((node) => node.classList.toggle("active", node.dataset.panel === panel));
}

async function loadDashboard() {
  state.data = await request("/api/bootstrap");
  render();
}

function render() {
  updateSelects();
  renderStats();
  renderSpotlight();
  renderOverview();
  renderLists();
  setPanel(state.panel);
}

async function handleFormSubmit(form, path, panel) {
  const payload = Object.fromEntries(new FormData(form).entries());
  state.data = await request(path, {
    method: "POST",
    body: JSON.stringify(payload)
  });
  form.reset();
  render();
  setPanel(panel);
}

elements.tabs.forEach((tab) => tab.addEventListener("click", () => setPanel(tab.dataset.panelTarget)));
elements.quickButtons.forEach((button) => button.addEventListener("click", () => setPanel(button.dataset.openPanel)));

elements.opportunityForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await handleFormSubmit(event.currentTarget, "/api/opportunities", "opportunities");
    showToast("Opportunity saved.");
  } catch (error) {
    showToast(error.message, true);
  }
});

elements.applicationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await handleFormSubmit(event.currentTarget, "/api/applications", "pipeline");
    showToast("Proposal created.");
  } catch (error) {
    showToast(error.message, true);
  }
});

elements.taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await handleFormSubmit(event.currentTarget, "/api/tasks", "deadlines");
    showToast("Deadline task saved.");
  } catch (error) {
    showToast(error.message, true);
  }
});

elements.documentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await handleFormSubmit(event.currentTarget, "/api/documents", "vault");
    showToast("Document record saved.");
  } catch (error) {
    showToast(error.message, true);
  }
});

loadDashboard().catch((error) => showToast(error.message, true));

