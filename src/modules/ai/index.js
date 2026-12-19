import { createAiClient } from '../../ai/client.js';

export const name = 'ai';

export function init(G) {
  const client = createAiClient(G);
  G.mods.ai = {
    discover: () => client.discover(),
    listModels: () => client.listModels(),
    chat: options => client.chat(options),
    complete: options => client.complete(options),
    getEndpoint: () => client.getEndpoint(),
    refreshModels: async () => {
      await client.discover();
      return client.listModels();
    },
  };
}
