const { ensureSchema, getDashboard, json, sql } = require("./_db");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    await ensureSchema();
    const body = JSON.parse(req.body || "{}");
    await sql`
      INSERT INTO grant_tasks (id, application_id, title, owner, due_date, priority, status)
      VALUES (
        ${crypto.randomUUID()},
        ${body.application_id},
        ${body.title || "Untitled task"},
        ${body.owner || ""},
        ${body.due_date || null},
        ${body.priority || "Medium"},
        ${body.status || "Open"}
      )
    `;
    return json(res, 200, await getDashboard());
  } catch (error) {
    return json(res, 500, { error: error.message });
  }
};

