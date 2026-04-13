const { chromium } = require("playwright");
const path = require("path");

const DEFAULT_PROFILE_DIR = path.join(__dirname, "profiles", "google-account");
const RECORDINGS_DIR = path.join(__dirname, "recordings");

async function joinMeeting(meetUrl) {
  console.log("[Bot] Launching browser with video recording...");

  const display = process.env.DISPLAY || ":99";
  const profileDir = process.env.PROFILE_DIR || DEFAULT_PROFILE_DIR;
  const pulseSink = process.env.PULSE_SINK || "meet_sink";

  console.log("[Bot] Using DISPLAY:", display);
  console.log("[Bot] Using profile:", profileDir);
  console.log("[Bot] Using audio sink:", pulseSink);

  const browser = await chromium.launchPersistentContext(profileDir, {
    // TRUE headless mode — no display window, no Xvfb needed
    headless: true,
    args: [
      "--disable-blink-features=AutomationControlled",
      "--use-fake-ui-for-media-stream",
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-infobars",
      "--window-size=1280,720",
      "--autoplay-policy=no-user-gesture-required",
      // Enable audio in headless (crucial for meeting audio capture)
      "--alsa-output-device=default",
    ],
    viewport: { width: 1280, height: 720 },
    permissions: ["camera", "microphone"],
    ignoreDefaultArgs: ["--enable-automation", "--mute-audio"],
    recordVideo: {
      dir: RECORDINGS_DIR,
      size: { width: 1280, height: 720 },
    },
    env: {
      ...process.env,
      PULSE_SINK: pulseSink,
    },
  });

  const page = browser.pages()[0] || (await browser.newPage());

  console.log("[Bot] Navigating to:", meetUrl);
  await page.goto(meetUrl, { waitUntil: "networkidle", timeout: 30000 });

  // Wait for pre-join screen to load
  await page.waitForTimeout(5000);

  // Mute mic and camera using keyboard shortcuts (most reliable method)
  // Ctrl+D = toggle microphone, Ctrl+E = toggle camera
  console.log("[Bot] Muting microphone (Ctrl+D)...");
  await page.keyboard.press("Control+d");
  await page.waitForTimeout(500);

  console.log("[Bot] Turning off camera (Ctrl+E)...");
  await page.keyboard.press("Control+e");
  await page.waitForTimeout(500);

  // Also try clicking the toggle buttons as fallback
  await tryMuteByClick(page);

  await page.waitForTimeout(1000);

  // Click "Join now" or "Ask to join" button
  const joined = await tryJoin(page);
  if (!joined) {
    console.error("[Bot] Could not find a join button. Check the Meet URL and login session.");
    await browser.close();
    process.exit(1);
  }

  console.log("[Bot] Successfully joined the meeting!");
  return { browser, page };
}

async function tryMuteByClick(page) {
  // Try multiple selector patterns for mic button
  const micSelectors = [
    '[aria-label*="Turn off microphone"]',
    '[aria-label*="turn off microphone"]',
    '[data-tooltip*="Turn off microphone"]',
    'button[aria-label*="microphone" i]:not([aria-label*="Turn on"])',
  ];
  for (const sel of micSelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 1000 })) {
        await btn.click();
        console.log("[Bot] Microphone muted via click.");
        break;
      }
    } catch {}
  }

  // Try multiple selector patterns for camera button
  const camSelectors = [
    '[aria-label*="Turn off camera"]',
    '[aria-label*="turn off camera"]',
    '[data-tooltip*="Turn off camera"]',
    'button[aria-label*="camera" i]:not([aria-label*="Turn on"])',
  ];
  for (const sel of camSelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 1000 })) {
        await btn.click();
        console.log("[Bot] Camera turned off via click.");
        break;
      }
    } catch {}
  }
}

async function tryJoin(page) {
  const joinSelectors = [
    'button:has-text("Join now")',
    'button:has-text("Ask to join")',
    'button:has-text("Join")',
    '[jsname="Qx7uuf"]',
  ];

  for (const selector of joinSelectors) {
    try {
      const btn = page.locator(selector).first();
      if (await btn.isVisible({ timeout: 2000 })) {
        await btn.click();
        console.log(`[Bot] Clicked join button: ${selector}`);
        return true;
      }
    } catch {}
  }
  return false;
}

module.exports = { joinMeeting };
