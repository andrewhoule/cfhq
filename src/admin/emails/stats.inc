<template data-stats-loader>
  <span class="flex h-[1lh] items-center justify-center [&>svg]:size-6!">{% include "components/_admin-spinner.njk" %}</span>
</template>
<dl class="grid text-center sm:grid-cols-2 xl:grid-cols-4 [&>div]:border-admin-border">
  <div class="p-4">
    <dt class="text-admin-muted text-[0.78rem] font-bold tracking-[0.05em] uppercase" data-stats-sent-label>Sent</dt>
    <dd class="mt-2 text-4xl font-bold text-admin-turquoise min-[1440px]:text-5xl" data-stats-sent></dd>
  </div>
  <div class="border-t p-4 sm:border-t-0 sm:border-l">
    <dt class="text-admin-muted text-[0.78rem] font-bold tracking-[0.05em] uppercase">Open rate</dt>
    <dd class="mt-2 text-4xl font-bold text-admin-turquoise min-[1440px]:text-5xl" data-stats-opens></dd>
  </div>
  <div class="border-t p-4 xl:border-t-0 xl:border-l">
    <dt class="text-admin-muted text-[0.78rem] font-bold tracking-[0.05em] uppercase">Click-through rate</dt>
    <dd class="mt-2 text-4xl font-bold text-admin-turquoise min-[1440px]:text-5xl" data-stats-clicks></dd>
  </div>
  <div class="border-t p-4 sm:border-l xl:border-t-0">
    <dt class="text-admin-muted text-[0.78rem] font-bold tracking-[0.05em] uppercase">Unsubscribes</dt>
    <dd class="mt-2 text-4xl font-bold text-admin-turquoise min-[1440px]:text-5xl" data-stats-unsubscribed></dd>
  </div>
</dl>
