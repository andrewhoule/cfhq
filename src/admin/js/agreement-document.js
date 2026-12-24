// Also executed in the PDF browser via page.evaluate. Keep this function self-contained.
export function populateAgreementDocument(agreement) {
  const article = document.querySelector('[data-agreement-document]');
  const formatDate = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC', dateStyle: 'medium',
  });
  const signed = date => date ? 'Signed ' + new Date(date).toLocaleDateString('en-US', {
    timeZone: 'America/New_York', dateStyle: 'long',
  }) : '';

  const appendTermsNode = (parent, node) => {
    if (!node) return;
    if (node.type === 'doc') {
      node.content?.forEach((child) => appendTermsNode(parent, child));
      return;
    }
    if (node.type === 'text') {
      let textNode = document.createTextNode(node.text || '');
      for (const mark of node.marks || []) {
        const tag = mark.type === 'bold' ? 'strong' : mark.type === 'italic' ? 'em' : null;
        if (!tag) continue;
        const wrapper = document.createElement(tag);
        wrapper.append(textNode);
        textNode = wrapper;
      }
      parent.append(textNode);
      return;
    }
    if (node.type === 'listItem') {
      const item = document.createElement('li');
      node.content?.forEach((child) => {
        if (child.type === 'paragraph') child.content?.forEach((textNode) => appendTermsNode(item, textNode));
        else appendTermsNode(item, child);
      });
      parent.append(item);
      return;
    }
    const tagByType = { paragraph: 'p', heading: 'h2', bulletList: 'ul', orderedList: 'ol', listItem: 'li', hardBreak: 'br' };
    const tag = tagByType[node.type];
    if (!tag) return;
    const element = document.createElement(tag);
    node.content?.forEach((child) => appendTermsNode(element, child));
    parent.append(element);
  };

  const dates = formatDate(agreement.startDate) + ' – ' + formatDate(agreement.endDate);
  article.querySelector('[data-client-name]').textContent = agreement.clientName;
  article.querySelector('[data-effective-dates]').textContent = dates;
  article.querySelector('[data-client-signature]').textContent = agreement.signature || '';
  article.querySelector('[data-provider-signature]').textContent = agreement.providerSignature || '';
  article.querySelector('[data-client-signature-name]').textContent = agreement.clientName;
  article.querySelector('[data-client-organization]').textContent = agreement.organization || '';
  article.querySelector('[data-client-signed]').textContent = signed(agreement.clientSignedAt || agreement.signedAt);
  article.querySelector('[data-provider-signed]').textContent = signed(agreement.providerSignedAt || agreement.signedAt);
  const terms = article.querySelector('[data-agreement-terms]');
  terms.replaceChildren();
  appendTermsNode(terms, agreement.termsContent);
  article.hidden = false;
  return dates;
}
