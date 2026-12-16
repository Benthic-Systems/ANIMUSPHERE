<script lang="ts">
  // "?" help button: details and jargon hide here, shown on hover, focus, or tap.
  let { id, text, ariaLabel }: { id: string; text: string; ariaLabel: string } = $props();
</script>

<span class="help-tip">
  <button type="button" class="help-tip-btn" aria-label={ariaLabel} aria-describedby={id}>?</button>
  <span class="help-tip-pop" id={id} role="tooltip">{text}</span>
</span>
