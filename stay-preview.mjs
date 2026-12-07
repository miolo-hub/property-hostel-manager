import { parsePaise } from './rent.mjs'
import { stayCharge } from './stays.mjs'

const form = document.querySelector('#stay-form')
if (form) {
  const output = document.querySelector('#stay-total')
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
  function updateTotal() {
    const fields = new FormData(form)
    const start = fields.get('checkIn')
    const end = fields.get('checkOut')
    const rate = fields.get('rate')
    if (!start || !end || !rate) {
      output.textContent = 'Enter dates and rate to see the total.'
      return
    }
    try {
      const total = stayCharge(start, end, fields.get('stayType'), parsePaise(rate))
      const received = parsePaise(fields.get('received') || '0')
      output.textContent = received > total
        ? 'The amount received exceeds the stay charge.'
        : 'Stay charge ' + format.format(total / 100) + ' · Still due ' + format.format((total - received) / 100)
    } catch (error) {
      output.textContent = error.message
    }
  }
  const phone = form.elements.namedItem('phone')
  phone.addEventListener('change', () => {
    const guest = [...phone.list.options].find(option => option.value === phone.value)
    const name = form.elements.namedItem('name')
    if (guest && !name.value) name.value = guest.dataset.name
  })
  form.addEventListener('input', updateTotal)
  updateTotal()
}
