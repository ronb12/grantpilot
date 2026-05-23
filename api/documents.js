const { ensureSchema, getDashboard, json, sql } = require("./_db");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    await ensureSchema();
    const body = JSON.parse(req.body || "{}");
    await sql`
      INSERT INTO grant_documents (id, application_id, name, doc_type, location, status, notes)
      VALUES (
        ${crypto.randomUUID()},
        ${body.application_id},
        ${body.name || "Untitled document"},
        ${body.doc_type || "General"},
        ${body.location || ""},
        ${body.status || "Draft"},
        ${body.notes || ""}
      )
    `;
    return json(res, 200, await getDashboard());
  } catch (error) {
    return json(res, 500, { error: error.message });
  }
};

