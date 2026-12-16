<script lang="ts">
  import type { PercentileRow } from '../lib/types';
  let { sqHeader, rows }: { sqHeader: string; rows: PercentileRow[] } = $props();
</script>

<table class="data-table">
  <caption class="visually-hidden">Pulls and Saint Quartz needed at each confidence level</caption>
  <thead>
    <tr>
      <th scope="col">Confidence</th>
      <th scope="col">Pulls needed</th>
      <th scope="col">{sqHeader}</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row (row.label)}
      <tr class:row-expected={row.kind === 'expected'} class:row-guarantee={row.kind === 'guarantee'}>
        <th scope="row">
          {row.label}
          {#if row.subtext}<span class="cell-subtext">{row.subtext}</span>{/if}
        </th>
        <td class="tnum">{row.pulls}</td>
        <td class="tnum">{row.sq}</td>
      </tr>
    {/each}
  </tbody>
</table>
