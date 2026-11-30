const base = require("./app.json").expo;

module.exports = ({ config }) => ({
  ...config,
  ...base,
  extra: {
    ...(base.extra || {}),
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
});
