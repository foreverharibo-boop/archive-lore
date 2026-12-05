// Archive Lore — AGPL-3.0-only
import { recallMessages } from './lore-retrieval.js';
import { validateSimulationContext } from './lore-simulation.js';

// Use the same turn for browser recall, server recall, relay and native WI scans.
export function recallMentionMessages(messages, options = {}) {
    if(options.simulationContext)return validateSimulationContext(options.simulationContext);
    // Continuing without new user text must not reuse a prior input.
    return options.generationType==='continue' ? [] : recallMessages(messages,options.generationType);
}
