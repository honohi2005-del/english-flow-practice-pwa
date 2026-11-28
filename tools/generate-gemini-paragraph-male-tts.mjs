import { spawn } from "node:child_process";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const INPUT_PATH = path.join(ROOT, "paragraphs-extra.js");
const OUTPUT_DIR = path.join(ROOT, "audio", "tts", "gemini-paragraphs-male");
const MODEL = "gemini-3.8-flash-lite-tts";
const VOICE = "Charon";
const STYLE = "Clear, friendly, natural American English for learners. Use a mature male voice. Speak at an easy conversational pace, with brief natural pauses between sentences. Read the transcript exactly as written.";
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

function readParagraphs(source) {
  const paragraphs = [];
  const pattern = /\{\s*id:\s*(\d+),\s*text:\s*("(?:\\.|[^"\\])*")\s*\}/g;
  for (const match of source.matchAll(pattern)) {
    paragraphs.push({ id: Number(match[1]), text: JSON.parse(match[2]) });
  }
  return paragraphs;
}

function extractAudioData(interaction) {
  if (interaction?.output_audio?.data) return interaction.output_audio.data;
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const content = steps[index]?.content;
    if (!Array.isArray(content)) continue;
    const audio = [...content].reverse().find((item) => item?.type === "audio" && item?.data);
    if (audio) return audio.data;
  }
  return "";
}

async function requestWav(text) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is required.");

  let lastStatus = 0;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    let response;
    try {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: MODEL,
          input: [{
            type: "user_input",
            content: [{
              type: "text",
              text,
              annotations: [{ type: "speech_metadata", style: STYLE }],
            }],
          }],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice: VOICE }] },
        }),
        signal: AbortSignal.timeout(120000),
      });
    } catch {
      lastStatus = 0;
    }

    if (response?.ok) {
      const payload = await response.json();
      const audioData = extractAudioData(payload);
      if (!audioData) throw new Error("Gemini returned no audio data.");
      return Buffer.from(audioData, "base64");
    }

    lastStatus = response?.status || lastStatus;
    if (response && ![408, 429, 500, 502, 503, 504].includes(response.status)) {
      throw new Error(`Gemini request failed with HTTP ${response.status}.`);
    }
    if (attempt < 6) {
      const delay = Math.min(60000, 1500 * (2 ** attempt)) + Math.floor(Math.random() * 1000);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw new Error(lastStatus
    ? `Gemini request retries exhausted (HTTP ${lastStatus}).`
    : "Gemini request retries exhausted (network error).");
}

async function convertToMp3(wavPath, mp3Path) {
  await new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, [
      "-hide_banner", "-loglevel", "error", "-y",
      "-i", wavPath,
      "-vn", "-ac", "1", "-ar", "24000",
      "-codec:a", "libmp3lame", "-b:a", "64k",
      mp3Path,
    ], { stdio: ["ignore", "ignore", "pipe"] });
    let errorOutput = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { errorOutput += chunk; });
    child.once("error", () => reject(new Error("Could not start ffmpeg.")));
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed (exit ${code}): ${errorOutput.trim().slice(0, 300)}`));
    });
  });
}

async function createClip(paragraph) {
  const outputPath = path.join(OUTPUT_DIR, `${paragraph.id}.mp3`);
  try {
    const current = await stat(outputPath);
    if (current.size > 0) return "skipped";
  } catch {
    // No existing output; this clip can be generated.
  }

  const token = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const wavPath = path.join(OUTPUT_DIR, `.${paragraph.id}.${token}.wav`);
  const mp3Path = path.join(OUTPUT_DIR, `.${paragraph.id}.${token}.mp3`);
  try {
    const wav = await requestWav(paragraph.text);
    if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF") {
      throw new Error(`Gemini audio for ${paragraph.id} was not a WAV file.`);
    }
    await writeFile(wavPath, wav, { flag: "wx" });
    await convertToMp3(wavPath, mp3Path);
    const mp3Info = await stat(mp3Path);
    if (mp3Info.size < 1000) throw new Error(`MP3 for ${paragraph.id} is unexpectedly small.`);
    try {
      await rename(mp3Path, outputPath);
    } catch (error) {
      if (error.code === "EEXIST") return "skipped";
      throw error;
    }
    return "generated";
  } finally {
    await Promise.all([
      rm(wavPath, { force: true }),
      rm(mp3Path, { force: true }),
    ]);
  }
}

async function main() {
  const source = await readFile(INPUT_PATH, "utf8");
  const paragraphs = readParagraphs(source);
  const ids = paragraphs.map(({ id }) => id);
  if (paragraphs.length !== 300 || ids[0] !== 901 || ids.at(-1) !== 1200) {
    throw new Error("Expected exactly 300 paragraphs with IDs 901–1200.");
  }

  const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
  let jobs = paragraphs;
  if (onlyArg) {
    const onlyId = Number(onlyArg.slice("--only=".length));
    jobs = paragraphs.filter(({ id }) => id === onlyId);
    if (jobs.length !== 1) throw new Error("Requested paragraph ID was not found.");
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  let completed = 0;
  let generated = 0;
  let skipped = 0;
  let cursor = 0;
  const workerCount = Math.min(3, jobs.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (cursor < jobs.length) {
      const index = cursor;
      cursor += 1;
      const paragraph = jobs[index];
      const result = await createClip(paragraph);
      completed += 1;
      if (result === "generated") generated += 1;
      else skipped += 1;
      console.log(`${completed}/${jobs.length} id=${paragraph.id} ${result}`);
    }
  }));

  if (!onlyArg) {
    const missing = [];
    for (const { id } of paragraphs) {
      try {
        const fileInfo = await stat(path.join(OUTPUT_DIR, `${id}.mp3`));
        if (fileInfo.size < 1000) missing.push(id);
      } catch {
        missing.push(id);
      }
    }
    if (missing.length) {
      throw new Error(`Audio files are still missing for ${missing.length} paragraphs.`);
    }
    await writeFile(path.join(OUTPUT_DIR, "manifest.json"), `${JSON.stringify({
      model: MODEL,
      voice: VOICE,
      voiceGender: "male",
      format: "mp3",
      sampleRate: 24000,
      bitrate: "64k",
      generatedAt: new Date().toISOString(),
      ids,
    }, null, 2)}\n`, "utf8");
  }

  console.log(`Complete: generated=${generated}, skipped=${skipped}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
