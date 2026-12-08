// The AI runs in a worker so the search doesn't block the page. The component
// imports this file with ?worker&inline: it's bundled into the page's script
// and started from a blob: URL as a classic worker, which is what lets it run
// in an iframe sandboxed with allow-scripts alone. The lint config rejects the
// other ways of starting a worker.

import { chooseMove, type AgentRequest } from './chooseMove.ts';

self.onmessage = (event: MessageEvent<AgentRequest>) => {
  void chooseMove(event.data, { post: (move) => postMessage(move) });
};
