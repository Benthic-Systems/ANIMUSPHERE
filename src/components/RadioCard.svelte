<script lang="ts">
  let {
    selected,
    title,
    description,
    onSelect,
    tabIndex = 0,
  }: { selected: boolean; title: string; description: string; onSelect: () => void; tabIndex?: number } = $props();
</script>

<button
  type="button"
  role="radio"
  aria-checked={selected}
  tabindex={tabIndex}
  class="radio-card"
  class:selected
  onclick={onSelect}
>
  <span class="radio-card-title">{title}</span>
  <span class="radio-card-desc">{description}</span>
</button>
