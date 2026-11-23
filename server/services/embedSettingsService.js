const fs = require('fs').promises;
const path = require('path');

const DEFAULT_SETTINGS_PATH = path.join(__dirname, '../data/embed-settings.json');
const DEFAULT_SETTINGS = { enabled: true };

function getSettingsPath() {
  const override = process.env.EMBED_SETTINGS_PATH?.trim();
  return override || DEFAULT_SETTINGS_PATH;
}

async function ensureSettingsFile() {
  const settingsPath = getSettingsPath();
  try {
    await fs.access(settingsPath);
  } catch {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(settingsPath, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf8');
  }
}

async function readSettingsFile() {
  await ensureSettingsFile();
  const raw = await fs.readFile(getSettingsPath(), 'utf8');
  const parsed = JSON.parse(raw);
  return {
    enabled: parsed.enabled !== false,
  };
}

async function getEmbedSettings() {
  return readSettingsFile();
}

async function setEmbedEnabled(enabled) {
  const settings = { enabled: Boolean(enabled) };
  await ensureSettingsFile();
  await fs.writeFile(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  return settings;
}

module.exports = {
  getEmbedSettings,
  setEmbedEnabled,
  getSettingsPath,
  DEFAULT_SETTINGS_PATH,
};
