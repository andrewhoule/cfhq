<dialog id="notifications" aria-labelledby="notifications-heading" closedby="any"
  class="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md translate-x-full overflow-hidden border-0 border-l border-admin-border bg-admin-blue p-0 text-white [--color-admin-turquoise:#8bd5ff] [&_:focus-visible]:outline-sky-300 shadow-xl transition-[translate,display,overlay] transition-discrete duration-300 ease-out open:translate-x-0 starting:open:translate-x-full motion-reduce:transition-none backdrop:bg-admin-navy/90">
  <div class="flex h-full flex-col">
    <header class="border-b border-admin-border bg-admin-blue px-5 pt-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="flex items-center gap-2 text-2xl text-white" id="notifications-heading"><span class="[text-box:trim-both_cap_alphabetic]">Notifications</span> <span class="notification-count leading-none tracking-normal tabular-nums" hidden data-notification-count><span class="[text-box:trim-both_cap_alphabetic]"></span></span></h2>
        <form method="dialog">
          <button type="submit" aria-label="Close Notifications" autofocus class="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-white/10">
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </form>
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-x-4 text-sm">
        {% for filter in ["Unread", "All"] %}
          <button type="button" data-filter="{{ filter | lower }}" class="[--button-radius:0px] cursor-pointer border-b-2 border-transparent py-3 font-semibold text-slate-300 hover:text-white aria-pressed:border-sky-300 aria-pressed:text-white">{{ filter }}</button>
        {% endfor %}
        <button type="button" data-read-all class="admin-inline-link ml-auto cursor-pointer py-2 disabled:opacity-50">Mark All as Read</button>
      </div>
    </header>
    <div class="overflow-y-auto overscroll-contain px-5 pb-5">
      <p class="mt-5 text-sm text-red-300 empty:hidden" role="alert" data-error></p>
      <div class="my-8 flex justify-center [&[hidden]]:hidden" role="status" data-loading hidden>
        {% include "components/_admin-spinner.njk" %}<span class="sr-only">Loading notifications</span>
      </div>
      <div data-items></div>
      <div class="flex justify-between gap-2">
        <button class="admin-button border-white/30 hover:bg-white/10 mt-4 [&[hidden]]:hidden" data-newer type="button" hidden>Newer</button>
        <button class="admin-button border-white/30 hover:bg-white/10 mt-4 ml-auto [&[hidden]]:hidden" data-older type="button" hidden>Older</button>
      </div>
    </div>
  </div>
  <template>
    <article class="relative flex items-start gap-3 border-b border-admin-border py-4">
      <span class="relative mt-0.5 shrink-0 text-sky-300">
        <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>
        <span data-dot class="absolute -top-1 -right-1 size-2 rounded-full bg-admin-tangerine ring-2 ring-admin-blue"></span>
      </span>
      <div class="min-w-0 flex-1">
        <a class="group block text-white no-underline after:absolute after:inset-0" data-link>
          <span data-heading></span>
          <span class="mt-1 block text-sm text-slate-200 wrap-anywhere" data-message></span>
          <span class="mt-2 block text-sm text-slate-400"><time></time> · <span class="admin-inline-link group-hover:text-admin-tangerine" data-action></span></span>
        </a>
      </div>
      <div class="relative flex shrink-0 gap-1">
        <button type="button" class="grid size-7 cursor-pointer place-items-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white [&[hidden]]:hidden" title="Mark as Read" data-read>
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
        </button>
        <button type="button" class="grid size-7 cursor-pointer place-items-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white" title="Dismiss Notification" data-dismiss>
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </div>
    </article>
  </template>
</dialog>
