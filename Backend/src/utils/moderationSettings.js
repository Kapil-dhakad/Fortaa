const db = require('../db/db');

let settingsTablePromise = null;

async function ensureSettingsTable() {
  if (settingsTablePromise) return settingsTablePromise;
  settingsTablePromise = (async () => {
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS platform_moderation_settings (
          id INTEGER PRIMARY KEY DEFAULT 1,
          require_opportunity_approval BOOLEAN DEFAULT FALSE,
          require_service_approval BOOLEAN DEFAULT FALSE,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await db.query(`
        INSERT INTO platform_moderation_settings (id, require_opportunity_approval, require_service_approval)
        VALUES (1, FALSE, FALSE)
        ON CONFLICT (id) DO NOTHING
      `);
    } catch (err) {
      settingsTablePromise = null;
      throw err;
    }
  })();
  return settingsTablePromise;
}

async function getModerationSettings() {
  if (!db.isDBConnected()) {
    return { requireOpportunityApproval: false, requireServiceApproval: false };
  }
  try {
    await ensureSettingsTable();
    const res = await db.query(
      'SELECT require_opportunity_approval, require_service_approval FROM platform_moderation_settings WHERE id = 1'
    );
    const row = res.rows[0] || {};
    return {
      requireOpportunityApproval: Boolean(row.require_opportunity_approval),
      requireServiceApproval: Boolean(row.require_service_approval),
    };
  } catch (err) {
    console.warn('getModerationSettings fallback:', err.message);
    return { requireOpportunityApproval: false, requireServiceApproval: false };
  }
}

async function updateModerationSettings({ requireOpportunityApproval, requireServiceApproval }) {
  await ensureSettingsTable();
  const current = await getModerationSettings();
  const nextOpp =
    typeof requireOpportunityApproval === 'boolean'
      ? requireOpportunityApproval
      : current.requireOpportunityApproval;
  const nextSvc =
    typeof requireServiceApproval === 'boolean'
      ? requireServiceApproval
      : current.requireServiceApproval;

  const res = await db.query(
    `UPDATE platform_moderation_settings
     SET require_opportunity_approval = $1,
         require_service_approval = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = 1
     RETURNING require_opportunity_approval, require_service_approval`,
    [nextOpp, nextSvc]
  );
  const row = res.rows[0] || {};
  return {
    requireOpportunityApproval: Boolean(row.require_opportunity_approval),
    requireServiceApproval: Boolean(row.require_service_approval),
  };
}

module.exports = {
  getModerationSettings,
  updateModerationSettings,
};
