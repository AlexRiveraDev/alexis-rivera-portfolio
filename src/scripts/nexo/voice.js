const messages = {
  offline: [
    "Voz no disponible. Puedes continuar en Chat.",
    "Voice is unavailable. You can continue in Chat.",
  ],
  permission: [
    "Permite el acceso al micrófono para hablar o continúa en Chat.",
    "Allow microphone access to talk or continue in Chat.",
  ],
  device: [
    "Comprueba el micrófono y el permiso del navegador.",
    "Check your microphone and browser permissions.",
  ],
  quota: [
    "Se alcanzó el límite de voz. El chat sigue disponible.",
    "Voice quota reached. Chat is still available.",
  ],
  busy: [
    "Espera un momento y vuelve a intentarlo.",
    "Please wait a moment and try again.",
  ],
  silent: [
    "No detecté una frase. Pulsa Hablar para reintentar.",
    "I didn’t catch that. Tap Talk to try again.",
  ],
  shorter: [
    "Prueba con una pregunta más corta.",
    "Please try a shorter question.",
  ],
  speech: [
    "La voz se interrumpió. Revisa la conversación en Chat.",
    "Voice was interrupted. Check the conversation in Chat.",
  ],
  timeout: [
    "Se agotó el tiempo. Puedes continuar en Chat.",
    "The request timed out. You can continue in Chat.",
  ],
};
async function api(path, signal, options = {}) {
  const response = await fetch("/api/nexo/" + path, {
    ...options,
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
  });
  if (!response.ok) {
    const code = (await response.json().catch(() => ({}))).error;
    throw Error(["limit", "abuse"].includes(code) ? "busy" : code || "offline");
  }
  return response;
}

function release(stream) {
  for (const track of stream.getTracks())
    if (track.readyState !== "ended") track.stop();
}

// Local endpoint detection keeps leading consonants, trims long initial silence,
// and bounds every utterance to 20 seconds of 16 kHz mono signed PCM.
async function capture(ctx, signal, start) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });
  let mic, node, timer;
  const stop = () => release(stream);
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    mic = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, "nexo-pcm", {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: "explicit",
    });
    return await new Promise((resolve, reject) => {
      const chunks = [];
      let speech = false,
        quiet = 0,
        voiced = 0,
        frames = 0;
      const abort = () => reject(Error("cancelled"));
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(() => reject(Error("silent")), 22000);
      stream.getAudioTracks()[0].onended = () => reject(Error("device"));
      node.port.onmessage = ({ data }) => {
        frames++;
        let energy = 0;
        for (const sample of data) energy += sample * sample;
        const loud = energy / data.length > 300 ** 2;
        if (loud) {
          voiced++;
          quiet = 0;
        } else quiet++;
        if (!speech && quiet > 3) voiced = 0;
        if (voiced >= 3) speech = true;
        chunks.push(data);
        if (!speech && chunks.length > 9) chunks.shift();
        if (!speech && frames >= 160) return reject(Error("silent"));
        if ((speech && quiet >= 18) || frames >= 400) {
          const pcm = new Int16Array(chunks.length * 800);
          chunks.forEach((block, i) => pcm.set(block, i * 800));
          signal.removeEventListener("abort", abort);
          resolve(pcm);
        }
      };
      node.onprocessorerror = () => reject(Error("device"));
      mic.connect(node);
      start();
    });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    stop();
    mic?.disconnect();
    node?.port.postMessage("stop");
    node?.port.close();
    node?.disconnect();
  }
}

async function playback(ctx, bytes, signal, started) {
  const audio = await ctx.decodeAudioData(bytes);
  signal.throwIfAborted();
  if (ctx.state !== "running") throw Error("device");
  const source = ctx.createBufferSource();
  source.buffer = audio;
  source.connect(ctx.destination);
  await new Promise((resolve, reject) => {
    const abort = () => {
      source.stop();
      reject(Error("cancelled"));
    };
    signal.addEventListener("abort", abort, { once: true });
    source.onended = () => {
      signal.removeEventListener("abort", abort);
      source.disconnect();
      resolve();
    };
    source.start();
    started();
  });
}

export function voiceSession(locale, render, ask, isBusy) {
  let session;
  const es = locale === "es";
  function stop(state = "ready") {
    session?.abort();
    session = undefined;
    render(state, "");
  }
  async function run() {
    if (isBusy()) return render("error", messages.busy[es ? 0 : 1]);
    const controller = (session = new AbortController()),
      signal = controller.signal;
    let ctx;
    try {
      render("starting", "");
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        !window.AudioWorkletNode
      )
        throw Error("device");
      ctx = new AudioContext();
      signal.addEventListener("abort", () => void ctx.close().catch(() => {}), {
        once: true,
      });
      await ctx.resume();
      const status = await (await api("voice", signal)).json();
      if (!status.available) throw Error("offline");
      await ctx.audioWorklet.addModule("/nexo-pcm.js");
      while (!signal.aborted) {
        render("starting", "");
        const pcm = await capture(ctx, signal, () => render("listening", ""));
        signal.throwIfAborted();
        render("recognizing", "");
        const turn = await (
          await api("recognize", signal, {
            method: "POST",
            body: pcm,
            headers: { "Content-Type": "application/octet-stream" },
          })
        ).json();
        signal.throwIfAborted();
        render("thinking", turn.text, turn.locale);
        const result = await ask(turn.text, { ...turn, signal });
        signal.throwIfAborted();
        if (!result || result.error) throw Error("speech");
        const caption = result.text.replace(/[*_#]/g, "");
        render("preparing", caption, result.lang);
        const audio = await api("speak", signal, {
          method: "POST",
          headers: { "X-Nexo-Turn": turn.id },
        });
        await playback(ctx, await audio.arrayBuffer(), signal, () =>
          render("responding", caption, result.lang),
        );
        signal.throwIfAborted();
        render("next", caption, result.lang);
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    } catch (error) {
      if (signal.aborted) return;
      controller.abort();
      session = undefined;
      const key =
        error.name === "NotAllowedError"
          ? "permission"
          : error.name === "TimeoutError"
            ? "timeout"
            : error.name === "NotFoundError" ||
                error.name === "NotReadableError"
              ? "device"
              : error.message;
      render(
        "error",
        (Object.hasOwn(messages, key) ? messages[key] : messages.speech)[
          es ? 0 : 1
        ],
      );
    }
  }
  return {
    play: () => stop(),
    pause: () => stop(),
    toggle: () => (session ? stop("muted") : run()),
    end: () => stop("ended"),
  };
}
