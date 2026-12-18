<div data-factor hidden>
  <h2 class="mb-4 text-xl font-semibold" data-factor-title>Two-Factor Authentication</h2>
  <form class="audience-form" method="post">
    <p data-help></p>
    <div data-pair hidden>
      <img eleventy:ignore class="mx-auto w-52" alt="Scan with your authenticator app">
      <details>
        <summary class="cursor-pointer">Enter a key manually</summary>
        <code class="break-all"></code>
      </details>
    </div>
    <div class="audience-form__field">
      <label for="factor-code">Authenticator code</label>
      <input id="factor-code" type="text" inputmode="numeric" autocomplete="one-time-code" required maxlength="32" spellcheck="false">
    </div>
    <p class="text-admin-alert-dark empty:hidden" role="alert"></p>
    <div class="grid justify-items-start gap-4">
      <button type="submit" class="audience-form__submit">Verify Code</button>
      <button type="button" class="audience-form__forgot-password underline" data-recovery>Use a Recovery Code</button>
      <button type="button" class="audience-form__forgot-password underline" data-cancel>Sign Out</button>
    </div>
  </form>
</div>
<div data-backup hidden>
  <h2 class="mb-4 text-xl font-semibold">Save Your Recovery Codes</h2>
  <p>Save these codes in a safe place before continuing. Each works once if you lose your authenticator. They won’t be shown again.</p>
  <pre class="my-5 select-all text-sm"></pre>
  <a href="/dashboard/" class="inline-flex items-center gap-2 bg-admin-blue px-4 py-2 text-sm font-semibold text-white hover:bg-admin-navy">Continue to Dashboard</a>
</div>
