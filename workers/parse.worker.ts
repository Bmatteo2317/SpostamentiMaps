/// <reference lib="webworker" />
import { parseTimeline } from "../lib/parser";

type Incoming = { type: "parse"; text: string };

const ctx = self as unknown as {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent<Incoming>) => void) | null;
};

ctx.onmessage = (event: MessageEvent<Incoming>) => {
  const message = event.data;
  if (!message || message.type !== "parse") return;

  try {
    ctx.postMessage({ type: "progress", phase: "parse", label: "Lettura del JSON" });
    const json = JSON.parse(message.text) as unknown;
    ctx.postMessage({ type: "progress", phase: "cluster", label: "Raggruppamento delle soste" });
    const result = parseTimeline(json);
    ctx.postMessage({ type: "done", result });
  } catch (error) {
    ctx.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Errore durante la lettura del file",
    });
  }
};
