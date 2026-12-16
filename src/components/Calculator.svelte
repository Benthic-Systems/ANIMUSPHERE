<script lang="ts">
  import { onMount } from 'svelte';
  import { decodeScenarios } from '../lib/codec';
  import { validateScenario } from '../lib/validate';
  import { getRuleset } from '../lib/rulesets';

  // Phase 0 scaffold island: proves the client-only mount + URL self-init path.
  // The real calculator UI lands in Phase 1 (plan §9). Components stay thin views
  // over pure lib/ transitions; no logic lives here beyond store bootstrap.
  let status = 'Booting calculator…';
  let scenarioCount = 0;

  onMount(() => {
    document.querySelector('[data-shell-skeleton]')?.remove();
    const { scenarios, notices } = decodeScenarios(window.location.search);
    let rendered = 0;
    for (const raw of scenarios) {
      const rulesetId = (raw as { rulesetId?: string })?.rulesetId;
      const ruleset = rulesetId ? getRuleset(rulesetId) : undefined;
      if (ruleset && validateScenario(raw, ruleset).ok) rendered++;
    }
    scenarioCount = rendered;
    const invalid = scenarios.length - rendered;
    const noticeSuffix = notices.length > 0 ? ` (${notices.join('; ')})` : '';
    status =
      rendered > 0
        ? `Loaded ${rendered} shared scenario${rendered === 1 ? '' : 's'}.${invalid > 0 ? ` ${invalid} could not be read.` : ''}${noticeSuffix}`
        : notices.includes('unknown-codec-version')
          ? 'This link uses a newer format this version cannot read safely.'
          : invalid > 0
            ? `This link's scenario${invalid === 1 ? '' : 's'} could not be read.${noticeSuffix}`
            : 'Calculator core ready (Phase 0 scaffold).';
  });
</script>

<section aria-label="ANIMUSPHERE — unofficial FGO summon odds calculator (fan tool)" style="min-height: var(--scaffold-height)">
  <h2>Summon odds calculator</h2>
  <p>{status}</p>
  {#if scenarioCount > 0}
    <p>Shared scenario loaded — full calculator interface arrives in Phase 1.</p>
  {:else}
    <p>Full calculator interface arrives in Phase 1. The pure calculation core, rulesets, and link format are in place.</p>
  {/if}
</section>
