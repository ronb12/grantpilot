const { ensureSchema, getDashboard, json, sql } = require("./_db");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    await ensureSchema();
    const body = JSON.parse(req.body || "{}");
    await sql`
      INSERT INTO grant_opportunities (id, title, organization, category, amount, deadline, fit_score, status, notes)
      VALUES (
        ${crypto.randomUUID()},
        ${body.title || "Untitled opportunity"},
        ${body.organization || "Unknown organization"},
        ${body.category || "General"},
        ${Number(body.amount || 0)},
        ${body.deadline || new Date().toISOString().slice(0, 10)},
        ${Number(body.fit_score || 50)},
        ${body.status || "Research"},
        ${body.notes || ""}
      )
    `;
    return json(res, 200, await getDashboard());
  } catch (error) {
    return json(res, 500, { error: error.message });
  }
};

