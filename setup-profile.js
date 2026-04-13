const { chromium } = require("playwright");
const path = require("path");

const PROFILE_DIR = path.join(__dirname, "profiles", "google-account");

async function setupProfile() {
  console.log("Launching browser for Google login...");
  console.log("Profile will be saved to:", PROFILE_DIR);

  const browser = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    args: [
      "--disable-blink-features=AutomationControlled",
      "--use-fake-ui-for-media-stream",
    ],
    viewport: { width: 1280, height: 720 },
  });

  const page = browser.pages()[0] || (await browser.newPage());
  await page.goto("https://accounts.google.com/");

  console.log("\n==========================================");
  console.log("  Please log in to your Google account.");
  console.log("  Once logged in, close the browser.");
  console.log("==========================================\n");

  // Wait until the browser is closed by the user
  await new Promise((resolve) => {
    browser.on("close", resolve);
  });

  console.log("Profile saved successfully!");
  console.log("You can now run the bot with: npm start -- <meet-url>");
}

setupProfile().catch((err) => {
  console.error("Error during profile setup:", err.message);
  process.exit(1);
});
