(() => {
  if (window.top !== window || location.protocol !== 'https:') return;
  const eligible = (el) =>
    el instanceof HTMLInputElement &&
    !el.disabled &&
    !el.readOnly &&
    /one-time-code|(?:^|[\s_-])otp(?:[\s_-]|$)|(?:verification|confirm|security|email)[-_ ]?code|код (?:из|подтверждения)/i.test(
      [el.autocomplete, el.name, el.id, el.placeholder, el.getAttribute('aria-label')].join(' '),
    );
  document.addEventListener(
    'focusin',
    (e) => {
      window.ipc?.postMessage(eligible(e.target) ? 'otp' : 'hide');
    },
    true,
  );
})();
