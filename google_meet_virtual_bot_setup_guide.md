# 🎥 Google Meet Virtual Meeting Bot (Free Setup Guide)

## 🧠 Overview
This guide explains how to build a **virtual meeting bot** that:
- Automatically joins Google Meet meetings
- Records video and audio
- Saves recordings locally

---

## ⚠️ Important Notes
- Google Meet has **no official API** for bots
- This method simulates a real user
- Use a **separate Google account** for the bot

---

# 🏗️ Architecture

```
Playwright → Opens Chrome → Joins Meeting
                     ↓
             System Audio Output
                     ↓
         Virtual Audio Sink (PulseAudio)
                     ↓
                FFmpeg Records
                     ↓
                MP4 File Saved
```

---

# 🔧 Requirements

## Install dependencies (Ubuntu/Linux)

```bash
sudo apt update
sudo apt install -y ffmpeg pulseaudio
pip install playwright
playwright install
```

---

# 🔊 Step 1: Setup Virtual Audio

Create a virtual audio sink:

```bash
pactl load-module module-null-sink sink_name=meet_sink
```

Verify:

```bash
pactl list short sinks
```

---

# 🎥 Step 2: Recording Script (FFmpeg)

Create `record.sh`:

```bash
#!/bin/bash

ffmpeg -y \
-f x11grab -i :0.0 \
-f pulse -i meet_sink.monitor \
-c:v libx264 -preset veryfast \
-c:a aac \
output_$(date +%Y%m%d_%H%M%S).mp4
```

Make executable:

```bash
chmod +x record.sh
```

---

# 🤖 Step 3: Playwright Bot Script

Create `bot.py`:

```python
import asyncio
from playwright.async_api import async_playwright

MEET_URL = "https://meet.google.com/xxx-xxxx-xxx"

async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        context = await browser.new_context()
        page = await context.new_page()

        # Open Google login
        await page.goto("https://accounts.google.com/")
        print("Login manually first time...")
        await page.wait_for_timeout(60000)

        # Open Meet link
        await page.goto(MEET_URL)

        # Wait for join button
        await page.wait_for_timeout(5000)

        # Click join (adjust selector if needed)
        try:
            await page.click('button:has-text("Join now")')
        except:
            print("Join button not found")

        print("Joined meeting...")

        # Stay in meeting
        await page.wait_for_timeout(3600000)

asyncio.run(run())
```

---

# ▶️ Step 4: Run the Bot

## 1. Start recording

```bash
./record.sh
```

## 2. Start bot

```bash
python bot.py
```

---

# 🔁 Step 5: Automation (Optional)

Use cron:

```bash
crontab -e
```

Example:

```bash
0 10 * * * /path/to/start_bot.sh
```

---

# 🧪 Testing Steps

1. Join meeting manually → test recording
2. Run bot → confirm auto join
3. Run both together

---

# 🚨 Troubleshooting

## No audio in recording
- Ensure Chrome outputs to `meet_sink`
- Check PulseAudio settings

## Bot not joining
- Update button selector
- Ensure login session active

## Recording black screen
- Check display `:0.0`

---

# 🚀 Improvements

- Auto rejoin on disconnect
- Upload recordings to cloud
- Add transcription (Whisper API)
- Detect meeting end automatically

---

# ✅ Summary

You are not building a true bot.

You are building:

> A computer that joins meetings and records itself.

This is the most reliable free approach.

---

**End of Guide**

