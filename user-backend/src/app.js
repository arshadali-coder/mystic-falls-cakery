const { loadConfig } = require('./config');
const { createApp } = require('./createApp');

const config = loadConfig();
const app = createApp({ config });

module.exports = app;
