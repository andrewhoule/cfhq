<template data-note-button>
  <button type="button" title="View Notes" aria-haspopup="dialog" aria-controls="contact-notes"
    class="grid size-7 cursor-pointer place-items-center rounded-md bg-transparent text-sky-300 hover:bg-white/10">
    <svg class="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M14 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9zM14 21v-5a2 2 0 0 1 2-2h5M7 8h10M7 12h4"/>
    </svg>
  </button>
</template>
<dialog id="contact-notes" aria-labelledby="contact-notes-title contact-notes-name" closedby="any"
  class="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md translate-x-full overflow-hidden border-0 bg-white p-0 text-admin-navy shadow-xl transition-[translate,display,overlay] transition-discrete duration-300 ease-out open:translate-x-0 starting:open:translate-x-full motion-reduce:transition-none backdrop:bg-admin-navy/90">
  <div class="flex h-full flex-col">
    <header class="flex items-start justify-between gap-4 border-b border-admin-border bg-admin-blue p-6">
      <div class="min-w-0">
        <p class="mb-1 text-admin-muted text-[0.78rem] font-bold tracking-[0.05em] uppercase" id="contact-notes-title">Notes</p>
        <h2 class="text-2xl wrap-anywhere" id="contact-notes-name"></h2>
      </div>
      <form method="dialog" class="flex shrink-0 gap-1">
        <button type="button" aria-label="Edit Notes" title="Edit Notes" data-note-edit class="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-white/10">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button type="button" aria-label="Delete Notes" title="Delete Notes" data-note-delete class="grid size-9 cursor-pointer place-items-center rounded-md text-red-300 hover:bg-white/10">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M5 6l1 14h12l1-14M9 6V3h6v3m-5 4v6m4-6v6"/></svg>
        </button>
        <button type="submit" aria-label="Close Notes" autofocus class="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-white/10">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </form>
    </header>
    <p class="overflow-y-auto overscroll-contain p-6 leading-relaxed whitespace-pre-wrap wrap-anywhere" data-note-text></p>
    <form class="overflow-y-auto overscroll-contain p-6" data-note-form hidden>
      <textarea name="notes" aria-labelledby="contact-notes-title" rows="7" class="block w-full resize-y rounded-lg border px-3 py-2 leading-relaxed"></textarea>
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="admin-button admin-button--ghost" data-note-cancel>Cancel</button>
        <button type="submit" class="admin-button admin-button--green">Save</button>
      </div>
    </form>
    <p role="alert" class="px-6 pb-4 text-admin-alert empty:hidden"></p>
  </div>
</dialog>
