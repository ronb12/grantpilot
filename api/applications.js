const { ensureSchema, getDashboard, json, sql } = require("./_db");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    await ensureSchema();
    const body = JSON.parse(req.body || "{}");
    await sql`
      INSERT INTO grant_applications (id, opportunity_id, applicant_name, stage, owner, ask_amount, forecast, submitted_on, notes)
      VALUES (
        ${crypto.randomUUID()},
        ${body.opportunity_id},
        ${body.applicant_name || "Unnamed applicant"},
        ${body.stage || "Research"},
        ${body.owner || ""},
        ${Number(body.ask_amount || 0)},
        ${body.forecast || "Pending"},
        ${body.submitted_on || null},
        ${body.notes || ""}
      )
    `;
    return json(res, 200, await getDashboard());
  } catch (error) {
    return json(res, 500, { error: error.message });
  }
};

