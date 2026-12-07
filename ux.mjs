function openSection() {
  const id = location.hash.slice(1)
  if (!/^[a-z][a-z0-9-]*$/.test(id)) return
  const section = document.getElementById(id)
  if (!section) return
  if (section instanceof HTMLDetailsElement) {
    section.open = true
    requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }))
  }
}

openSection()
window.addEventListener('hashchange', openSection)
document.addEventListener('click', event => {
  const area = event.target.closest('button[data-area-name]')
  if (!area || !area.form) return
  const input = area.form.elements.namedItem('name')
  input.value = area.dataset.areaName
  for (const button of area.parentElement.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === area))
  }
  area.form.elements.namedItem('bedCount').focus()
})

const propertyForm = document.querySelector('[data-property-form]')
if (propertyForm) {
  const type = propertyForm.elements.namedItem('type')
  const hostelField = propertyForm.querySelector('[data-hostel-tracking]')
  function showTracking() {
    hostelField.hidden = type.value !== 'hostel'
    propertyForm.elements.namedItem('tracking').disabled = hostelField.hidden
  }
  type.addEventListener('change', showTracking)
  showTracking()
}
