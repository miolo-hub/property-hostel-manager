for (const form of document.querySelectorAll('form[data-expense]')) {
  const property = form.elements.namedItem('property')
  const target = form.elements.namedItem('target')
  function filter() {
    for (const option of target.options) {
      option.disabled = Boolean(option.dataset.property && option.dataset.property !== property.value)
      option.hidden = option.disabled
    }
    if (target.selectedOptions[0]?.disabled) target.value = ''
  }
  property.addEventListener('change', filter)
  filter()
}
