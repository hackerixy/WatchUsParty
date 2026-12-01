const base = require("./app.json").expo;

module.exports = ({ config }) => ({
  ...config,
  ...base,
  extra: {
    ...(base.extra || {}),
    apiUrl: process.env.EXPO_PUBLIC_API_URL || "",
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
});
