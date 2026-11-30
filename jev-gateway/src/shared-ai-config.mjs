/**
 * Non-privileged config helper for PopPIM's `jev_activity_triage` AI feature.
 * Reads from an injected non-service-role loader (never touches SUPABASE_SERVICE_ROLE_KEY),
 * caches for 60 minutes, and retains the last-good feature assignment on transient errors.
 */

export const SHARED_AI_CACHE_TTL_MS = 60 * 60 * 1000;
const ERROR_RETRY_MS = 60 * 1000;

export function createPoppimAiFeatureReader({ loadFeature }) {
  let lastGood = null;
  let nextRefreshAt = 0;

  async function getTriageModel() {
    if (lastGood && Date.now() < nextRefreshAt) return lastGood;
    try {
      const feature = await loadFeature('poppim', 'jev_activity_triage');
      const model = typeof feature?.primary_model === 'string' && feature.primary_model.trim()
        ? feature.primary_model.trim()
        : null;
      lastGood = model;
      nextRefreshAt = Date.now() + SHARED_AI_CACHE_TTL_MS;
      return lastGood;
    } catch {
      nextRefreshAt = Date.now() + ERROR_RETRY_MS;
      return lastGood;
    }
  }

  return {
    getTriageModel,
    reset() {
      lastGood = null;
      nextRefreshAt = 0;
    },
  };
}
