const path = require("path");
const { joinMeeting } = require("./bot");
const { AudioRecorder, mergeVideoAudio } = require("./recorder");

const meetUrl = process.argv[2];

if (!meetUrl || !meetUrl.includes("meet.google.com")) {
  console.error("Usage: node index.js <google-meet-url>");
  console.error("Example: node index.js https://meet.google.com/abc-defg-hij");
  process.exit(1);
}

async function main() {
  const audioRecorder = new AudioRecorder();
  let browser = null;
  let page = null;

  const shutdown = async (signal) => {
    console.log(`\n[Main] Received ${signal}. Shutting down...`);

    // 1. Stop audio recording first
    const audioPath = await audioRecorder.stop();
    if (audioPath) console.log(`[Main] Audio saved: ${audioPath}`);

    // 2. Get the video's original path BEFORE closing browser
    //    (After browser.close(), the video file will be at that path)
    let videoPath = null;
    try {
      if (page && page.video()) {
        videoPath = await page.video().path();
        console.log(`[Main] Video will be saved at: ${videoPath}`);
      }
    } catch {}

    // 3. Close browser context — this finalizes the video file
    if (browser) {
      try {
        await browser.close();
        console.log("[Main] Browser closed.");
      } catch {}
    }

    // 4. Verify video file exists after browser close
    if (videoPath && !require("fs").existsSync(videoPath)) {
      console.log("[Main] Video file not found at expected path.");
      videoPath = null;
    }

    // 5. Merge video + audio into final MP4
    if (videoPath && audioPath) {
      console.log("[Main] Merging video + audio into final MP4...");
      const finalPath = mergeVideoAudio(videoPath, audioPath);
      console.log(`\n========================================`);
      console.log(`  Final recording: ${finalPath}`);
      console.log(`========================================\n`);
    } else if (videoPath) {
      console.log(`\n[Main] Video-only: ${videoPath}`);
    } else if (audioPath) {
      console.log(`\n[Main] Audio-only: ${audioPath}`);
    } else {
      console.log("\n[Main] No recording files were created.");
    }

    process.exit(0);
  };

  let shuttingDown = false;
  const handleSignal = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    shutdown(signal);
  };
  process.on("SIGINT", () => handleSignal("SIGINT"));
  process.on("SIGTERM", () => handleSignal("SIGTERM"));

  // Join the meeting (Playwright records video automatically)
  const session = await joinMeeting(meetUrl);
  browser = session.browser;
  page = session.page;

  // Wait for meeting to render, then start audio recording
  console.log("[Main] Waiting for meeting to render...");
  await new Promise((r) => setTimeout(r, 5000));

  audioRecorder.start();

  console.log("[Main] Bot is in the meeting. Recording video + audio.");
  console.log("[Main] Press Ctrl+C to stop and save recording.\n");

  await new Promise(() => {});
}

main().catch((err) => {
  console.error("[Main] Fatal error:", err.message);
  process.exit(1);
});
