<div data-factor class="text-left" hidden{% if env.environment == "development" %} data-preview-enabled{% endif %}>
  <h2 class="mb-3 text-left font-admin-body! text-xl font-bold sm:text-2xl" data-factor-title>Two-Factor Authentication</h2>
  <form class="audience-form" method="post">
    <p id="factor-help" class="text-left" data-help></p>
    <div data-pair hidden>
      <img eleventy:ignore class="w-52" alt="Scan with your authenticator app">
      <details>
        <summary class="cursor-pointer">Enter a key manually</summary>
        <code class="break-all"></code>
      </details>
    </div>
    <div data-digits role="group" aria-label="Authenticator code" aria-describedby="factor-help" class="my-3 grid grid-cols-6 gap-2 sm:gap-3 [&[hidden]]:hidden" hidden>
      {% for digit in range(1, 7) %}
        <input type="text" inputmode="numeric" autocomplete="{{ 'one-time-code' if digit == 1 else 'off' }}"
          aria-label="Digit {{ digit }} of 6" pattern="[0-9]" required
          class="h-14 w-full min-w-0 rounded-lg! border-gray-400! p-0! text-center text-2xl! font-bold focus:border-admin-tangerine! focus:outline-2 focus:outline-admin-tangerine sm:h-16">
      {% endfor %}
    </div>
    <div class="audience-form__field text-left [&[hidden]]:hidden" data-long-code>
      <label for="factor-code">Authenticator code</label>
      <input id="factor-code" class="focus:border-admin-tangerine! focus:outline-2 focus:outline-admin-tangerine" type="text" autocomplete="off" required maxlength="32" spellcheck="false">
    </div>
    <label data-remember-device class="flex w-fit cursor-pointer items-center gap-2 font-normal! [&[hidden]]:hidden">
      <input type="checkbox" class="size-4 shrink-0 cursor-pointer accent-admin-blue">
      Remember this device
    </label>
    <p class="text-admin-alert-dark empty:hidden" role="alert"></p>
    <div class="grid justify-items-start gap-4">
      <button type="submit" class="audience-form__submit inline-flex items-center gap-2 disabled:opacity-55">
        <span data-factor-submit-label>Verify</span>
      </button>
      <div class="grid justify-items-start gap-1">
        <button type="button" class="audience-form__forgot-password underline" data-recovery>Use a Recovery Code</button>
        <button type="button" class="audience-form__forgot-password underline" data-cancel>Sign Out</button>
      </div>
    </div>
  </form>
</div>
<div data-backup hidden>
  <h2 class="mb-4 text-xl font-semibold">Save Your Recovery Codes</h2>
  <p>Save these codes in a safe place before continuing. Each works once if you lose your authenticator. They won’t be shown again.</p>
  <pre class="my-5 select-all text-sm"></pre>
  <a href="/dashboard/" class="inline-flex items-center gap-2 bg-admin-blue px-4 py-2 text-sm font-semibold text-white hover:bg-admin-navy">Continue to Dashboard</a>
</div>
