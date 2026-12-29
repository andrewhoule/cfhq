<template data-stats-loader>
  <span class="flex h-[1lh] items-center [&>svg]:size-6!">{% include "components/_admin-spinner.njk" %}</span>
</template>
<dl class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  <div class="rounded-lg border border-admin-border bg-white p-4">
    <dt class="text-[#5a5a5a] text-[0.78rem] font-bold tracking-[0.05em] uppercase" data-stats-sent-label>Sent</dt>
    <dd class="mt-1 text-3xl font-bold" data-stats-sent></dd>
  </div>
  <div class="rounded-lg border border-admin-border bg-white p-4">
    <dt class="text-[#5a5a5a] text-[0.78rem] font-bold tracking-[0.05em] uppercase">Open rate</dt>
    <dd class="mt-1 text-3xl font-bold" data-stats-opens></dd>
  </div>
  <div class="rounded-lg border border-admin-border bg-white p-4">
    <dt class="text-[#5a5a5a] text-[0.78rem] font-bold tracking-[0.05em] uppercase">Click-through rate</dt>
    <dd class="mt-1 text-3xl font-bold" data-stats-clicks></dd>
  </div>
  <div class="rounded-lg border border-admin-border bg-white p-4">
    <dt class="text-[#5a5a5a] text-[0.78rem] font-bold tracking-[0.05em] uppercase">Unsubscribes</dt>
    <dd class="mt-1 text-3xl font-bold" data-stats-unsubscribed></dd>
  </div>
</dl>
