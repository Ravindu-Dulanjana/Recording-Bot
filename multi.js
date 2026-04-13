const { spawn, execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const BASE_PROFILE = path.join(__dirname, "profiles", "google-account");
const PROFILES_DIR = path.join(__dirname, "profiles");

const meetUrls = process.argv.slice(2);

if (meetUrls.length === 0) {
  console.error("Usage: node multi.js <meet-url-1> <meet-url-2> ...");
  console.error("Example: node multi.js https://meet.google.com/abc https://meet.google.com/def");
  process.exit(1);
}

console.log(`[Multi] Starting ${meetUrls.length} parallel meeting(s)...`);

// Verify base profile exists
if (!fs.existsSync(BASE_PROFILE)) {
  console.error(`[Multi] Base profile not found at ${BASE_PROFILE}`);
  console.error(`[Multi] Run 'npm run setup-profile' first to log in.`);
  process.exit(1);
}

// Ensure environment is set up
console.log(`[Multi] Setting up environment for ${meetUrls.length} slot(s)...`);
try {
  execSync(`bash setup-environment.sh ${meetUrls.length}`, {
    stdio: "inherit",
    cwd: __dirname,
  });
} catch (err) {
  console.error("[Multi] Environment setup failed:", err.message);
  process.exit(1);
}

// Copy base profile to per-instance dirs (Chrome locks profiles to one instance)
function prepareProfile(instanceId) {
  const instanceProfile = path.join(PROFILES_DIR, `instance_${instanceId}`);
  if (fs.existsSync(instanceProfile)) {
    // Clean up any lock files from previous runs
    try {
      const lockFile = path.join(instanceProfile, "SingletonLock");
      if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
    } catch {}
    return instanceProfile;
  }
  console.log(`[Multi] Copying profile for instance ${instanceId}...`);
  execSync(`cp -r "${BASE_PROFILE}" "${instanceProfile}"`);
  return instanceProfile;
}

// Spawn a worker for each meeting URL
const workers = [];

meetUrls.forEach((meetUrl, i) => {
  const sinkName = `meet_sink_${i}`;
  const profileDir = prepareProfile(i);

  console.log(`\n[Multi] Spawning worker ${i}:`);
  console.log(`  URL:     ${meetUrl}`);
  console.log(`  SINK:    ${sinkName}`);
  console.log(`  PROFILE: ${profileDir}`);

  // Clean env without DISPLAY (we run truly headless)
  const childEnv = { ...process.env };
  delete childEnv.DISPLAY;

  const worker = spawn("node", ["index.js", meetUrl], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...childEnv,
      PULSE_SINK: sinkName,
      PROFILE_DIR: profileDir,
      INSTANCE_ID: String(i),
    },
  });

  const prefix = `[Meet${i}]`;

  worker.stdout.on("data", (data) => {
    data.toString().split("\n").filter(Boolean).forEach((line) => {
      console.log(`${prefix} ${line}`);
    });
  });

  worker.stderr.on("data", (data) => {
    data.toString().split("\n").filter(Boolean).forEach((line) => {
      console.error(`${prefix} ${line}`);
    });
  });

  worker.on("close", (code) => {
    console.log(`${prefix} Worker exited with code ${code}`);
  });

  workers.push({ id: i, worker, prefix });
});

// Graceful shutdown — forward SIGINT to all workers
let shuttingDown = false;
process.on("SIGINT", () => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log("\n[Multi] Stopping all meetings...");
  workers.forEach(({ worker, prefix }) => {
    console.log(`[Multi] Sending SIGINT to ${prefix}...`);
    try { worker.kill("SIGINT"); } catch {}
  });

  // Wait for all workers to exit, then exit
  Promise.all(
    workers.map(
      ({ worker }) =>
        new Promise((resolve) => {
          if (worker.exitCode !== null) resolve();
          else worker.on("close", resolve);
        })
    )
  ).then(() => {
    console.log("[Multi] All meetings stopped. Recordings saved in recordings/");
    process.exit(0);
  });

  // Hard exit after 60 seconds
  setTimeout(() => {
    console.log("[Multi] Timeout — force exiting.");
    process.exit(1);
  }, 60000);
});

console.log("\n[Multi] All workers spawned. Press Ctrl+C to stop all meetings.");
