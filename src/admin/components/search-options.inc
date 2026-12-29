{% macro searchOptions(optionsId, label) %}
  <button class="absolute top-0 right-0 grid size-11 cursor-pointer place-items-center text-admin-blue" type="button" aria-label="Browse {{ label }}" aria-expanded="false" aria-controls="{{ optionsId }}" data-recipient-toggle disabled>
    <svg class="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
  </button>
  <div class="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-admin-border bg-white shadow-lg" hidden data-recipient-menu>
    <ul class="m-0 max-h-48 list-none overflow-y-auto rounded-md p-0 wrap-anywhere [&>li]:cursor-pointer [&>li]:px-3 [&>li]:py-2 [&>li:hover]:bg-admin-khaki [&>li[aria-selected=true]]:bg-admin-khaki" id="{{ optionsId }}" role="listbox" aria-label="{{ label }}" data-recipient-options></ul>
  </div>
{% endmacro %}
