{% set accountIcon = "grid size-10 cursor-pointer place-items-center [--button-radius:50%] rounded-(--button-radius) border-0 bg-transparent text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white" %}
{% set accountAction = "flex w-full cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2 py-2.5 text-left text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white [&[hidden]]:hidden" %}
<header class="sticky top-0 z-30 flex h-(--app-header-height) items-center justify-end bg-admin-navy px-4 md:px-12 [&[hidden]]:hidden" data-app-header hidden>
  <div class="relative flex shrink-0 items-center gap-2">
    {% include "./notification-button.inc" %}
    <a class="{{ accountIcon }} aria-[current=page]:bg-white/20" href="/settings/" aria-label="Settings" title="Settings"{% if page.url == "/settings/" %} aria-current="page"{% endif %}>
      <svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
        <path d="m9.5 4 .6-2h3.8l.6 2 2.3 1.3 2.1-.5 1.9 3.3-1.5 1.6v4.6l1.5 1.6-1.9 3.3-2.1-.5-2.3 1.3-.6 2h-3.8l-.6-2-2.3-1.3-2.1.5-1.9-3.3 1.5-1.6V9.7L3.2 8.1l1.9-3.3 2.1.5Z"/>
        <circle cx="12" cy="12" r="3.4"/>
      </svg>
    </a>
    <button class="{{ accountIcon }} aria-expanded:bg-white/20" type="button" aria-label="Profile" title="Profile" aria-controls="app-profile" aria-expanded="false">
      <svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <circle cx="12" cy="9" r="3.3"/>
        <path d="M5 19a7.5 7.5 0 0 1 14 0"/>
      </svg>
    </button>
    <div id="app-profile" hidden class="absolute right-0 top-full z-10 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border admin-popover p-1.5 shadow-lg">
      {% if env.developmentSync %}
        <button class="{{ accountAction }} disabled:cursor-wait disabled:opacity-55" type="button" data-dev-sync hidden>
          <svg class="size-4.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4v5h-5M4 20v-5h5M5.5 9a7 7 0 0 1 11.6-4L20 9M4 15l2.9 4a7 7 0 0 0 11.6-4"/></svg>
          <span data-sync-label>Sync From Production</span>
        </button>
      {% endif %}
      <button class="{{ accountAction }}" type="button" data-admin-layout-logout>
        <svg class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" transform="translate(24 0) scale(-1 1)"/></svg>
        Log Out
      </button>
    </div>
  </div>
</header>
