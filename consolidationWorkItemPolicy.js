// Collection and consolidation use the explicitly selected prompt for every narrator copy.
export function buildConsolidationWorkItemOptions(workItem, selectedOptions = {}, { selectedPromptText = '' } = {}) {
  return { ...selectedOptions, promptText: selectedPromptText };
}
