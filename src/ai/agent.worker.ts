// The AI runs in a module worker so the search doesn't block the page.
// The component starts it with new Worker(new URL(...), { type: 'module' }).

import { chooseMove, type AgentRequest } from './chooseMove.ts';

self.onmessage = (event: MessageEvent<AgentRequest>) => {
  void chooseMove(event.data, { post: (move) => postMessage(move) });
};
