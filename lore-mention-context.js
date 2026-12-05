// Archive Lore — AGPL-3.0-only
import { recallMessages } from './lore-retrieval.js';
import { validateSimulationContext } from './lore-simulation.js';

// Use the same turn for browser recall, server recall, relay and native WI scans.
export function recallMentionMessages(messages, options = {}) {
    return options.simulationContext
        ? validateSimulationContext(options.simulationContext)
        : recallMessages(messages,options.generationType);
}
