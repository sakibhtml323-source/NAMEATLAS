// Preload so the Playwright suites drive a stock Firefox over WebDriver BiDi:
//   FF=/path/to/firefox BROWSER=firefox node -r ./tests/firefox_stock.js tests/browser.js
const pw = require('playwright'); const launch = pw.firefox.launch.bind(pw.firefox);
pw.firefox.launch = (o = {}) => launch({ ...o, channel: 'moz-firefox', executablePath: process.env.FF });
