import { solve } from "./solver";
import type { Circuit } from "./model";
self.onmessage = (
  e: MessageEvent<{ circuit: Circuit; failed: string[]; version: number }>,
) =>
  self.postMessage({
    result: solve(e.data.circuit, e.data.failed),
    version: e.data.version,
  });
