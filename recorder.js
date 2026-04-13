const { spawn, execSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const RECORDINGS_DIR = path.join(__dirname, "recordings");

class AudioRecorder {
  constructor() {
    this.process = null;
    this.audioPath = null;
  }

  /**
   * Start recording audio only from the PulseAudio virtual sink.
   */
  start() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const sinkName = process.env.PULSE_SINK || "meet_sink";
    const instanceId = process.env.INSTANCE_ID || "";
    const suffix = instanceId ? `_${instanceId}` : "";
    this.audioPath = path.join(RECORDINGS_DIR, `audio${suffix}_${timestamp}.wav`);

    // Record raw audio from virtual sink — WAV is lossless and easy to merge later
    const args = [
      "-y",
      "-f", "pulse",
      "-i", `${sinkName}.monitor`,
      "-ac", "2",
      "-ar", "44100",
      this.audioPath,
    ];

    console.log(`[AudioRecorder] Starting audio recording -> ${this.audioPath}`);

    this.process = spawn("ffmpeg", args, {
      stdio: ["pipe", "pipe", "pipe"],
      detached: true,
    });

    this.process.stderr.on("data", (data) => {
      const msg = data.toString();
      if (msg.includes("Error") || msg.includes("No such") || msg.includes("Connection refused")) {
        console.error("[AudioRecorder FFmpeg]", msg.trim());
      }
    });

    this.process.on("error", (err) => {
      console.error("[AudioRecorder] Failed to start FFmpeg:", err.message);
    });
  }

  /**
   * Stop audio recording. Returns the audio file path.
   */
  stop() {
    return new Promise((resolve) => {
      if (!this.process) {
        resolve(null);
        return;
      }

      console.log("[AudioRecorder] Stopping audio recording...");

      this.process.on("close", (code) => {
        console.log(`[AudioRecorder] FFmpeg exited with code ${code}`);
        resolve(this.audioPath);
      });

      // Send 'q' to FFmpeg stdin for graceful stop
      try {
        this.process.stdin.write("q\n");
      } catch {
        try { process.kill(-this.process.pid, "SIGTERM"); } catch {}
      }

      setTimeout(() => {
        try { process.kill(-this.process.pid, "SIGKILL"); } catch {}
        resolve(this.audioPath);
      }, 10000);
    });
  }
}

/**
 * Merge Playwright's video file with the audio file into a final MP4.
 * @param {string} videoPath - Path to Playwright's .webm video
 * @param {string} audioPath - Path to the WAV audio file
 * @returns {string} Path to the merged output MP4
 */
function mergeVideoAudio(videoPath, audioPath) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const instanceId = process.env.INSTANCE_ID || "";
  const suffix = instanceId ? `_${instanceId}` : "";
  const outputPath = path.join(RECORDINGS_DIR, `meeting${suffix}_${timestamp}.mp4`);

  console.log(`[Merge] Merging video + audio...`);
  console.log(`  Video: ${videoPath}`);
  console.log(`  Audio: ${audioPath}`);
  console.log(`  Output: ${outputPath}`);

  // Verify files exist and are non-empty
  try {
    const videoStat = fs.statSync(videoPath);
    const audioStat = fs.statSync(audioPath);
    console.log(`  Video size: ${(videoStat.size / 1024).toFixed(1)} KB`);
    console.log(`  Audio size: ${(audioStat.size / 1024).toFixed(1)} KB`);
    if (videoStat.size < 1000) {
      console.error("[Merge] Video file is empty or too small!");
      return videoPath;
    }
  } catch (err) {
    console.error("[Merge] Input file check failed:", err.message);
    return videoPath;
  }

  // -map 0:v:0 -map 1:a:0: explicitly take video from input 0, audio from input 1
  // -vf "fps=30": force smooth 30fps (duplicates frames to fill gaps)
  // -af "aresample=async=1": keep audio in sync with video
  // -shortest: stop when the shorter stream ends
  const cmd = [
    "ffmpeg", "-y",
    "-i", `"${videoPath}"`,
    "-i", `"${audioPath}"`,
    "-map", "0:v:0",
    "-map", "1:a:0",
    "-vf", '"fps=30"',
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "23",
    "-c:a", "aac",
    "-b:a", "192k",
    "-af", '"aresample=async=1"',
    "-shortest",
    `"${outputPath}"`,
  ].join(" ");

  console.log(`[Merge] Running: ${cmd}`);

  try {
    execSync(cmd, { stdio: ["pipe", "pipe", "pipe"], timeout: 300000 });
    console.log(`[Merge] Done! Final recording: ${outputPath}`);

    // Clean up temp files
    try { fs.unlinkSync(videoPath); } catch {}
    try { fs.unlinkSync(audioPath); } catch {}

    return outputPath;
  } catch (err) {
    console.error("[Merge] FFmpeg failed:");
    if (err.stderr) console.error(err.stderr.toString().slice(-2000));
    console.log(`[Merge] Video-only file: ${videoPath}`);
    console.log(`[Merge] Audio-only file: ${audioPath}`);
    return videoPath;
  }
}

module.exports = { AudioRecorder, mergeVideoAudio };
