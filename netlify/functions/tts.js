const { EdgeTTS } = require("node-edge-tts");

const ALLOWED_VOICES = new Set(["fa-IR-FaridNeural", "fa-IR-DilaraNeural"]);

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };

  try {
    const input = JSON.parse(event.body || "{}");
    const rawText = typeof input.text === "string" ? input.text.trim() : "";
    // Edge voices pause too long on full stops and ellipses; use a short comma-like break.
    const text = rawText
      .replace(/[.…。۔]+/g, "،")
      .replace(/،{2,}/g, "،")
      .replace(/\s*،\s*/g, "، ")
      .replace(/،\s*$/g, "");
    const voice = ALLOWED_VOICES.has(input.voice) ? input.voice : "fa-IR-FaridNeural";
    const allowedRates = new Set(["+0%", "+4%", "+7%", "+10%", "+5%"]);
    const allowedPitches = new Set(["-6Hz", "-4Hz", "+0Hz", "+5Hz", "+7Hz"]);
    const rate = allowedRates.has(input.rate) ? input.rate : "+4%";
    const pitch = allowedPitches.has(input.pitch) ? input.pitch : "+0Hz";
    if (!text) return { statusCode: 400, headers, body: JSON.stringify({ error: "متنی برای خواندن ارسال نشده است." }) };
    if (text.length > 500) return { statusCode: 413, headers, body: JSON.stringify({ error: "متن بیش از حد طولانی است؛ حداکثر ۵۰۰ نویسه مجاز است." }) };

    const tts = new EdgeTTS({
      voice,
      lang: "fa-IR",
      outputFormat: "audio-24khz-96kbitrate-mono-mp3",
      saveSubtitles: false,
      rate,
      pitch,
      volume: "+0%",
      timeout: 25000
    });
    const chunks = [];
    for await (const chunk of tts.streamAudio(text)) {
      if (Buffer.isBuffer(chunk)) chunks.push(chunk);
    }
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error("سرویس Edge TTS فایل صوتی تولید نکرد.");

    return {
      statusCode: 200,
      headers: { ...headers, "Content-Type": "audio/mpeg" },
      isBase64Encoded: true,
      body: audio.toString("base64")
    };
  } catch (error) {
    console.error("TTS function error:", error);
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({ error: `تولید صدای فارسی ناموفق بود: ${error?.message || "خطای ارتباط با سرویس گفتار"}` })
    };
  }
};
