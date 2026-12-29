<div class="audience-detail-actions" data-detail-actions hidden>
  {% if editHref %}
  <a class="admin-button admin-button--ghost audience-detail-action" href="{{ editHref }}" data-button data-detail-edit>
  {% else %}
  <button class="admin-button admin-button--ghost audience-detail-action" type="button" data-detail-edit>
  {% endif %}
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
    <span>Edit</span>
  {% if editHref %}</a>{% else %}</button>{% endif %}
  <button class="admin-button admin-button--danger audience-detail-action" type="button" data-detail-delete>
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>
    <span>Delete</span>
  </button>
</div>
