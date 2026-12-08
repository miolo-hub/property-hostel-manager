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

const tenantForm = document.querySelector('[data-tenant-form]')
if (tenantForm) {
  const property = tenantForm.elements.namedItem('propertyId')
  const location = tenantForm.elements.namedItem('location')
  function updateSpaces() {
    const selected = location.selectedOptions[0]
    for (const option of location.options) {
      option.disabled = Boolean(option.dataset.property && option.dataset.property !== property.value)
      option.hidden = option.disabled
    }
    if (selected?.disabled) location.value = ''
    const anySpaces = [...location.options].some(option => option.value && !option.disabled)
    location.options[0].textContent = !property.value ? 'Choose a property or hostel first' :
      anySpaces ? 'Choose a vacant space' : 'No vacant spaces in this property'
    location.setCustomValidity(anySpaces ? '' : 'Choose a property with a vacant space.')
  }
  property.addEventListener('change', updateSpaces)
  updateSpaces()
}
