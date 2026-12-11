chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action !== 'FILL_FORM' || !msg.curriculo) return;
  const cv = msg.curriculo;

  const regras = [
    { match: ['nome', 'name', 'full_name', 'fullname', 'candidato'], valor: cv.nome },
    { match: ['email', 'e-mail'], valor: cv.email },
    { match: ['tel', 'phone', 'celular', 'whatsapp', 'mobile'], valor: cv.tel1 },
    { match: ['cidade', 'city'], valor: cv.cidade },
    { match: ['estado', 'uf', 'state'], valor: cv.estado },
    { match: ['linkedin', 'portfolio', 'url'], valor: cv.linkedin },
    { match: ['objetivo', 'cargo', 'headline', 'title'], valor: cv.objetivo },
    { match: ['resumo', 'summary', 'sobre', 'about', 'bio', 'apresentacao'], valor: cv.resumo || cv.objetivo }
  ];

  let preenchidos = 0;
  const campos = document.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="password"]), textarea');

  campos.forEach((el) => {
    if (el.disabled || el.readOnly) return;
    const assinatura = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
    for (const regra of regras) {
      if (regra.valor && regra.match.some((m) => assinatura.includes(m))) {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
          || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
        if (nativeSetter && el.tagName === 'INPUT') {
          nativeSetter.call(el, regra.valor);
        } else {
          el.value = regra.valor;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        preenchidos++;
        break;
      }
    }
  });

  sendResponse({ preenchidos });
});
