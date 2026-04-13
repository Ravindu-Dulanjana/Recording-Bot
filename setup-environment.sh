#!/bin/bash
# Setup PulseAudio virtual sinks for parallel meeting recording.
# Browser runs in TRUE headless mode — no Xvfb display needed.
# Usage: ./setup-environment.sh [count]
#   count: number of parallel meeting slots to create (default 1)

set -e

COUNT=${1:-1}

echo "Setting up audio environment for $COUNT parallel meeting slot(s)..."
echo ""

# --- PulseAudio ---
if ! pulseaudio --check 2>/dev/null; then
  echo "[...] Starting PulseAudio..."
  pulseaudio --start --exit-idle-time=-1
  sleep 1
  echo "[OK] PulseAudio started."
else
  echo "[OK] PulseAudio is already running."
fi

echo ""

# --- Per-instance PulseAudio sinks ---
for ((i=0; i<COUNT; i++)); do
  SINK_NAME="meet_sink_$i"

  if pactl list short sinks 2>/dev/null | grep -q "\b$SINK_NAME\b"; then
    echo "[OK] Sink '$SINK_NAME' already exists."
  else
    echo "[...] Creating sink '$SINK_NAME'..."
    pactl load-module module-null-sink sink_name=$SINK_NAME sink_properties=device.description="MeetBotSink$i"
    echo "[OK] Sink '$SINK_NAME' created."
  fi
done

echo ""
echo "========================================="
echo "  Environment ready for $COUNT slot(s)!"
echo "========================================="
echo ""
echo "Run a single meeting (truly headless, no browser window):"
echo "  PULSE_SINK=meet_sink_0 npm start -- <meet-url>"
echo ""
echo "Run multiple meetings in parallel:"
echo "  node multi.js <url1> <url2> <url3> ..."
