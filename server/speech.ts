import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import type { Language } from "./knowledge.ts";

export const region = "eastus",
  voice = "es-MX-JorgeMultilingualNeural";
export type Transcript = { text: string; locale: Language };
export type Speech = {
  recognize(pcm: Buffer, signal: AbortSignal): Promise<Transcript>;
  synthesize(ssml: string, signal: AbortSignal): Promise<Buffer>;
};
export class SpeechError extends Error {}
const locales = { es: "es-MX", en: "en-US" } as const;

// Only server-generated text enters this template. Insert markup after escaping.
export function speechMarkup(text: string, language: Language) {
  const plain = text
    .replace(/[*_#\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const short =
    plain.length <= 2000
      ? plain
      : plain.slice(0, 1940).replace(/\s+\S*$/, "") +
        (language === "es"
          ? "… Sigue leyendo en el chat."
          : "… Continue reading in chat.");
  const xml = short
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(
      /\b(SEO|GEO|AEO|CRM|API|PHP|HTML|CSS|SQL|IA|AI|CV)\b/g,
      '<say-as interpret-as="characters">$1</say-as>',
    )
    .replace(
      /\b(Node\.js|Next\.js|JavaScript|React|WhatsApp|WordPress|Shopify|DeepSeek|HubSpot|Full Stack|Growth Engineer)\b/gi,
      (word) =>
        language === "es"
          ? '</lang><lang xml:lang="en-US">' +
            word +
            '</lang><lang xml:lang="es-MX">'
          : word,
    );
  const body =
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' +
    locales[language] +
    '"><voice name="' +
    voice +
    '"><lang xml:lang="' +
    locales[language] +
    '">' +
    xml +
    "</lang></voice></speak>";
  return body.replaceAll('<lang xml:lang="es-MX"></lang>', "");
}

export function azureSpeech(
  key: string,
  request: typeof fetch = fetch,
): Speech {
  sdk.Recognizer.enableTelemetry(false);
  return {
    async recognize(pcm, signal) {
      signal.throwIfAborted();
      const cfg = sdk.SpeechConfig.fromSubscription(key, region);
      const languages = sdk.AutoDetectSourceLanguageConfig.fromLanguages([
        "es-MX",
        "en-US",
      ]);
      const input = sdk.AudioInputStream.createPushStream(
        sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1),
      );
      let closed = false;
      const audio = sdk.AudioConfig.fromStreamInput(input);
      const recognizer = sdk.SpeechRecognizer.FromConfig(cfg, languages, audio);
      try {
        const result = await new Promise<sdk.SpeechRecognitionResult>(
          (resolve, reject) => {
            signal.addEventListener(
              "abort",
              () => reject(new SpeechError("timeout")),
              { once: true },
            );
            recognizer.recognizeOnceAsync(resolve, () =>
              reject(new SpeechError("speech")),
            );
            input.write(Uint8Array.from(pcm).buffer);
            input.close();
            closed = true;
          },
        );
        if (result.reason === sdk.ResultReason.Canceled) {
          const details = sdk.CancellationDetails.fromResult(result);
          throw new SpeechError(
            details.ErrorCode === sdk.CancellationErrorCode.TooManyRequests
              ? "quota"
              : "speech",
          );
        }
        if (
          result.reason !== sdk.ResultReason.RecognizedSpeech ||
          !result.text?.trim()
        )
          throw new SpeechError("silent");
        const locale =
          sdk.AutoDetectSourceLanguageResult.fromResult(result).language;
        if (locale !== "es-MX" && locale !== "en-US")
          throw new SpeechError("silent");
        return {
          text: result.text.trim(),
          locale: locale === "es-MX" ? "es" : "en",
        };
      } finally {
        // The SDK push stream owns EOF. AudioConfig.close() expects an async
        // turnOff(), but PushAudioInputStream implements a synchronous no-op.
        if (!closed) input.close();
        recognizer.close();
      }
    },
    async synthesize(ssml, signal) {
      const response = await request(
        "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1",
        {
          method: "POST",
          redirect: "error",
          signal,
          headers: {
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
            "User-Agent": "NexoPortfolio",
          },
          body: ssml,
        },
      );
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("audio/")
      ) {
        await response.body?.cancel();
        throw new SpeechError(response.status === 429 ? "quota" : "speech");
      }
      const audio = Buffer.from(await response.arrayBuffer());
      if (!audio.length) throw new SpeechError("speech");
      return audio;
    },
  };
}
export function configuredSpeech() {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  if (
    !key ||
    (process.env.AZURE_SPEECH_REGION || region) !== region ||
    (process.env.AZURE_SPEECH_VOICE || voice) !== voice
  )
    return null;
  return azureSpeech(key);
}
