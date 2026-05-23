const { neon } = require("@neondatabase/serverless");

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const sql = neon(databaseUrl);

let schemaReady;

async function ensureSchema() {
  if (schemaReady) return schemaReady;

  schemaReady = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS grant_opportunities (
        id text PRIMARY KEY,
        title text NOT NULL,
        organization text NOT NULL,
        category text NOT NULL,
        amount numeric(12,2) NOT NULL DEFAULT 0,
        deadline date NOT NULL,
        fit_score integer NOT NULL DEFAULT 50,
        status text NOT NULL DEFAULT 'Research',
        notes text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS grant_applications (
        id text PRIMARY KEY,
        opportunity_id text NOT NULL REFERENCES grant_opportunities(id) ON DELETE CASCADE,
        applicant_name text NOT NULL,
        stage text NOT NULL DEFAULT 'Research',
        owner text NOT NULL DEFAULT '',
        ask_amount numeric(12,2) NOT NULL DEFAULT 0,
        forecast text NOT NULL DEFAULT 'Pending',
        submitted_on date,
        notes text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS grant_tasks (
        id text PRIMARY KEY,
        application_id text NOT NULL REFERENCES grant_applications(id) ON DELETE CASCADE,
        title text NOT NULL,
        owner text NOT NULL DEFAULT '',
        due_date date,
        priority text NOT NULL DEFAULT 'Medium',
        status text NOT NULL DEFAULT 'Open',
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS grant_documents (
        id text PRIMARY KEY,
        application_id text NOT NULL REFERENCES grant_applications(id) ON DELETE CASCADE,
        name text NOT NULL,
        doc_type text NOT NULL,
        location text NOT NULL DEFAULT '',
        status text NOT NULL DEFAULT 'Draft',
        notes text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `;
  })();

  return schemaReady;
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

async function seedDemoData() {
  const existing = await sql`SELECT id FROM grant_opportunities LIMIT 1`;
  if (existing.length) return;

  const firstOpportunityId = crypto.randomUUID();
  const secondOpportunityId = crypto.randomUUID();
  const firstApplicationId = crypto.randomUUID();
  const secondApplicationId = crypto.randomUUID();

  await sql`
    INSERT INTO grant_opportunities (id, title, organization, category, amount, deadline, fit_score, status, notes)
    VALUES
      (${firstOpportunityId}, ${"Community Workforce Innovation Grant"}, ${"Florida Economic Partnership"}, ${"Small Business"}, ${180000}, ${"2026-06-12"}, ${87}, ${"Research"}, ${"Strong match for training, apprenticeships, and employer retention outcomes."}),
      (${secondOpportunityId}, ${"Neighborhood Resilience Capital Fund"}, ${"Civic Futures Network"}, ${"Nonprofit / Church"}, ${95000}, ${"2026-06-22"}, ${76}, ${"Qualified"}, ${"Needs capital budget, impact narrative, and three partner letters."})
  `;

  await sql`
    INSERT INTO grant_applications (id, opportunity_id, applicant_name, stage, owner, ask_amount, forecast, submitted_on, notes)
    VALUES
      (${firstApplicationId}, ${firstOpportunityId}, ${"Bradley Workforce Collective"}, ${"Drafting"}, ${"Ronell"}, ${150000}, ${"Likely"}, ${null}, ${"Budget worksheet is 80 percent complete; need labor-market summary."}),
      (${secondApplicationId}, ${secondOpportunityId}, ${"Panhandle Hope Center"}, ${"Review"}, ${"Ops Lead"}, ${85000}, ${"Pending"}, ${"2026-05-29"}, ${"Board packet and capital quotes are ready for final attachment pass."})
  `;

  await sql`
    INSERT INTO grant_tasks (id, application_id, title, owner, due_date, priority, status)
    VALUES
      (${crypto.randomUUID()}, ${firstApplicationId}, ${"Finish impact metrics narrative"}, ${"Ronell"}, ${"2026-06-05"}, ${"High"}, ${"Open"}),
      (${crypto.randomUUID()}, ${firstApplicationId}, ${"Upload workforce budget spreadsheet"}, ${"Finance"}, ${"2026-06-06"}, ${"Medium"}, ${"In Progress"}),
      (${crypto.randomUUID()}, ${secondApplicationId}, ${"Collect partner commitment letters"}, ${"Programs"}, ${"2026-05-27"}, ${"High"}, ${"Open"})
  `;

  await sql`
    INSERT INTO grant_documents (id, application_id, name, doc_type, location, status, notes)
    VALUES
      (${crypto.randomUUID()}, ${firstApplicationId}, ${"Workforce Budget FY26"}, ${"Budget"}, ${"Drive / GrantPilot / Bradley Workforce Collective"}, ${"Ready"}, ${"Updated with wage offsets and employer match."}),
      (${crypto.randomUUID()}, ${secondApplicationId}, ${"Resilience Narrative Draft"}, ${"Narrative"}, ${"Drive / GrantPilot / Panhandle Hope Center"}, ${"Review"}, ${"Needs executive summary trim and outcomes paragraph."})
  `;
}

async function getDashboard() {
  await ensureSchema();
  await seedDemoData();

  const opportunities = await sql`
    SELECT id, title, organization, category, amount, deadline, fit_score, status, notes, created_at
    FROM grant_opportunities
    ORDER BY deadline ASC, created_at DESC
  `;

  const applications = await sql`
    SELECT id, opportunity_id, applicant_name, stage, owner, ask_amount, forecast, submitted_on, notes, created_at
    FROM grant_applications
    ORDER BY created_at DESC
  `;

  const applicationIds = applications.map((item) => item.id);
  const tasks = applicationIds.length
    ? await sql`
        SELECT id, application_id, title, owner, due_date, priority, status, created_at
        FROM grant_tasks
        WHERE application_id = ANY(${applicationIds})
        ORDER BY due_date ASC NULLS LAST, created_at DESC
      `
    : [];
  const documents = applicationIds.length
    ? await sql`
        SELECT id, application_id, name, doc_type, location, status, notes, created_at
        FROM grant_documents
        WHERE application_id = ANY(${applicationIds})
        ORDER BY created_at DESC
      `
    : [];

  const activeApplication = applications[0] || null;
  const activeTasks = activeApplication ? tasks.filter((item) => item.application_id === activeApplication.id) : [];
  const activeDocuments = activeApplication ? documents.filter((item) => item.application_id === activeApplication.id) : [];

  return {
    opportunities,
    applications,
    tasks,
    documents,
    activeApplicationId: activeApplication ? activeApplication.id : null,
    stats: {
      opportunities: opportunities.length,
      totalPipeline: applications.reduce((sum, item) => sum + Number(item.ask_amount || 0), 0),
      nextDeadline: opportunities[0] ? opportunities[0].deadline : null,
      readyDocs: documents.filter((item) => item.status === "Ready").length,
      activeTasks: tasks.filter((item) => item.status !== "Done").length,
      likelyAwards: applications.filter((item) => item.forecast === "Likely").length
    },
    spotlight: {
      application: activeApplication,
      tasks: activeTasks,
      documents: activeDocuments
    }
  };
}

module.exports = {
  sql,
  json,
  ensureSchema,
  getDashboard
};

