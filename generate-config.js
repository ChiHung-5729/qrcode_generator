// Vercel Build Script: 從環境變數動態產生前端讀取用的 config.js
const fs = require("fs");
const path = require("path");

const envConfig = {
  FIREBASE_API_KEY: process.env.FIREBASE_API_KEY || "",
  FIREBASE_AUTH_DOMAIN: process.env.FIREBASE_AUTH_DOMAIN || "",
  FIREBASE_DATABASE_URL: process.env.FIREBASE_DATABASE_URL || "",
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || "",
  FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET || "",
  FIREBASE_MESSAGING_SENDER_ID: process.env.FIREBASE_MESSAGING_SENDER_ID || "",
  FIREBASE_APP_ID: process.env.FIREBASE_APP_ID || "",
  FIREBASE_MEASUREMENT_ID: process.env.FIREBASE_MEASUREMENT_ID || ""
};

const output = `// Auto-generated at build time from environment variables\nwindow.ENV = ${JSON.stringify(envConfig, null, 2)};\n`;

fs.writeFileSync(path.join(__dirname, "config.js"), output, "utf8");
console.log("Generated config.js from environment variables.");
