# Product Requirements Document: Property & Hostel Manager

## 1. Product overview

A simple app for owners who manage rental houses, buildings, godowns and paying guest hostels.

The app helps the owner answer everyday questions quickly:

- Which tenants have paid this month?
- Who still owes rent, and how much?
- Which houses, rooms or beds are vacant?
- When does a guest’s stay end?
- How much refundable deposit do I owe tenants who leave?
- What did I spend on groceries, electricity, repairs and labour?
- What did a vacant property cost me this month?
- How much money came in and went out?

The interface should feel approachable, like Groww: a clean home screen, clear numbers, familiar labels and short steps. It should work well for someone who does not want to learn accounting terms.

## 2. The problem

The owner manages several types of property and income:

- Buildings with floors and separate rental units
- Godowns
- Paying guest hostels with several rooms and possibly several beds in each room
- Hostel stays paid monthly, as well as short stays of one, two or three days

Today, records can be spread across memory, messages, notebooks and bank transactions. This makes it easy to forget a rent collection, miss a guest’s checkout, lose track of an empty room, or overlook bills and repair costs.

The app should keep each property’s people, payments, expenses and availability in one place.

## 3. Product goals

1. Make rent due dates and unpaid amounts hard to miss.
2. Show vacancy clearly at the property, room and bed level.
3. Track monthly tenants and short-stay hostel guests.
4. Keep refundable deposits separate from rent income.
5. Record property expenses, including costs for vacant units.
6. Show an understandable monthly summary for each property and for the whole portfolio.
7. Make routine tasks quick enough to complete on a phone.

## 4. Out of scope for the first version

- Online rent collection or payment processing
- Automatic bank account syncing
- Tax filing, accounting ledgers or formal bookkeeping
- Public booking website or guest marketplace
- Automated staff payroll
- Complex owner, partner or investor accounting
- Legal contract generation

The first version should let the owner enter payments and expenses manually, and keep a clear history.

## 5. Main users

### Owner

The primary user. They add properties, tenants and guests, record money received and spent, and review what is due.

### Staff member — later version

A staff member may record a payment, guest arrival or expense, while the owner controls settings and sees all reports. The first version can be designed for one owner and add staff access later.

## 6. Key terms in the app

Use plain language in the interface.

| App label | Meaning |
|---|---|
| Rent | Payment for staying in a house, godown or hostel |
| Refundable deposit | Money held and expected to be returned when the tenant leaves |
| Rent paid in advance | Rent paid before the month or stay it covers |
| Amount due | Money the tenant or guest still needs to pay |
| Expense | Money spent on the property, such as a bill, repair or groceries |
| Vacant | The unit, room or bed is currently available |

A refundable deposit should not be added to rent income. It is money the owner may need to return later. The app should keep a separate record of the deposit collected, any deductions, and the amount refunded.

## 7. Property structure

The owner should be able to organize property in a way that matches how they describe it in everyday life.

### Rental property

**Property → Floor (optional) → Unit**

Example:

- Lakshmi Building
  - Ground floor
    - House 1
    - House 2
  - First floor
    - House 3

A godown can be added as a property with one or more rentable units.

### Paying guest hostel

**Property → Room → Bed (optional)**

Example:

- Sai PG Hostel
  - Room 101
    - Bed 1
    - Bed 2
  - Room 102
    - Bed 1
    - Bed 2
    - Bed 3

The owner can manage a whole room as one unit or track each bed separately. During setup, the app asks which method they prefer.

## 8. Main navigation

Use five clear sections:

1. **Home** — what needs attention today
2. **Properties** — buildings, units, rooms and availability
3. **People** — tenants and hostel guests
4. **Money** — payments and expenses
5. **Reports** — monthly and property summaries

A prominent **+ Add** button should be available for frequent tasks:

- Record rent
- Add a tenant or guest
- Record an expense
- Add a short stay
- Add a property or unit

## 9. Home screen

The home screen should answer “What needs my attention?” without overwhelming the owner.

### Summary cards

- **Collected this month**
- **Still to collect**
- **Expenses this month**
- **Occupied / vacant units**

Tapping a card opens the relevant list.

### Attention list

Show urgent or upcoming items, such as:

- Rent due today
- Rent overdue
- Guest checkout today
- Room or bed available
- Deposit refund pending
- Electricity bill due
- A house vacant this month

Each item should include the property name and a direct action, such as **Record payment**, **Check out guest** or **Add bill**.

### Recent activity

Show the latest actions, for example:

- ₹8,000 rent received from Ravi for House 2
- ₹1,250 electricity bill recorded for Lakshmi Building
- Anu checked into Room 101, Bed 2

## 10. Property management

### Add a property

Required information:

- Property name
- Property type: rental building, godown, PG hostel or other
- Address (optional)
- Notes (optional)

For a building, the owner can add floors and units. Floors can be skipped if they are not useful.

For a hostel, the owner can add rooms and set the number of beds in each room.

### Unit details

Each house, godown, room or bed can have:

- Name or number
- Property and floor, if applicable
- Default monthly rent or daily rate
- Current status: vacant, occupied, reserved or unavailable
- Notes
- Optional recurring charges, such as maintenance

### Availability view

The property page should show availability clearly, using a simple list or room grid.

For a hostel, show each room and bed with its status. The owner should be able to filter by **Available**, **Occupied**, **Reserved** and **Checkout due**.

The app should show vacancy for the selected date, not just today, so the owner can see upcoming checkouts.

## 11. Tenants and monthly hostel guests

### Add a tenant or guest

Record:

- Name
- Phone number
- Unit, room or bed
- Move-in date
- Monthly rent
- Rent due day, such as the 5th of each month
- Refundable deposit collected
- Rent already paid in advance, if any
- Optional notes and identity-document reminder

The app should not require every optional field before saving.

### Tenant record

A tenant’s page should show:

- Current unit
- Move-in date
- Monthly rent
- Deposit collected
- Rent due and paid
- Payment history
- Expenses or deductions connected to their move-out, if applicable
- Move-out date and deposit refund history

### Rent schedule

When a monthly tenant is added, the app creates a rent due item each month based on their due day.

The owner can record:

- Full payment
- Partial payment
- Payment covering multiple months
- Advance rent covering a future month

A payment should show its date, amount, method and the month or period it covers. Suggested methods: cash, bank transfer, UPI and other.

If a tenant pays part of the rent, the remaining amount stays visible as due. The app must not mark the month fully paid until the full amount is covered.

## 12. Hostel stays, including day-wise stays

The app must support both monthly stays and short stays.

### Create a stay

The owner chooses:

- Guest name and phone number
- Room and bed, or room if beds are not tracked
- Check-in date and time
- Check-out date and time
- Stay type: daily or monthly
- Rate and total amount
- Deposit, if collected
- Amount received and remaining amount due

The app should make it easy to create a stay for one, two or three days. The owner should be able to set a date range and see the calculated charge before saving.

### Avoiding double bookings

A room or bed cannot have two overlapping active stays or reservations. If the selected space is already occupied or reserved for those dates, the app should explain the conflict and suggest available spaces.

### Check-in and checkout

- At check-in, change the room or bed to **Occupied**.
- Before checkout, show any unpaid amount and deposit details.
- At checkout, record any extra charges or agreed deductions.
- Mark the space as **Available** after checkout is completed.
- Keep the guest’s stay and payment history for future reference.

A guest’s name and phone number should be reusable if they return.

## 13. Deposits and refunds

The app should keep these amounts separate:

1. Rent due
2. Rent paid in advance
3. Refundable deposit

When a tenant or guest leaves, the owner can record:

- Deposit originally collected
- Deductions, with a reason, such as repairs or unpaid bills
- Amount returned
- Date and payment method
- Amount still to return, if any

The tenant record should show whether the deposit is **Held**, **Partly returned** or **Fully returned**.

A deduction should be visible in the history. It should not silently change the original deposit amount.

## 14. Expenses

### Add an expense

Record:

- Amount
- Date
- Property
- Optional floor, unit, room or bed
- Category
- Description or note
- Payment method
- Optional receipt photo

Suggested categories:

- Electricity
- Water
- Groceries
- Repairs
- Labour
- Cleaning
- Internet
- Maintenance
- Other

### Shared expenses

Some expenses apply to a whole hostel or building, such as groceries or a shared electricity bill. The owner can record them against the property without selecting a room.

The app should let the owner add a note explaining how a shared cost was used. It should not force the owner to split the expense across tenants.

### Vacant property costs

The owner must be able to record an expense for a vacant house, room or godown. The monthly report should still show this cost even when the unit earned no rent.

This makes it possible to see the cost of keeping an empty property.

### Recurring bills

The owner can set reminders for regular bills, such as monthly electricity, water or internet bills. A reminder is not counted as an expense until the owner records that the bill was paid.

## 15. Payments and money history

The Money section should have two simple lists:

- **Money received**
- **Money spent**

A payment record should include the payer, property or unit, amount, date, method and what the payment is for. Examples include rent for December, a deposit, or a short stay.

The app should let the owner correct a mistaken record. Corrections should leave a clear history so the owner can understand what changed.

## 16. Monthly summaries and reports

### Portfolio summary

For a selected month, show:

- Rent due
- Rent received
- Rent still due
- Other income received, if recorded
- Expenses paid
- Refundable deposits held
- Deposit refunds paid
- Occupied and vacant units
- Vacant-unit expenses

### Property summary

Each property should have its own monthly summary with:

- Rent due and received
- Unpaid rent
- Expenses by category
- Vacant units
- Income and expenses for the month
- Deposit balance held for current tenants and guests

### Important distinction

The app should distinguish between:

- **Rent due**: what tenants were expected to pay for the month
- **Money received**: what the owner actually collected
- **Expenses paid**: what the owner actually spent
- **Deposits held**: money that may need to be returned

This keeps the monthly view understandable without requiring the owner to know accounting terms.

### Export

The owner should be able to export a selected month or property summary as a PDF or spreadsheet for personal records.

## 17. Reminders and notifications

Allow the owner to turn reminders on or off.

Suggested reminders:

- Rent due today
- Rent overdue
- Guest checkout tomorrow or today
- Reserved stay starting soon
- Deposit refund still pending
- Bill reminder due

Notifications should be brief and useful. The owner should be able to open the relevant record directly from a reminder.

In the first version, reminders can appear inside the app. Phone notifications can be added if the owner enables them.

## 18. Key user journeys

### Record monthly rent

1. Open Home or the tenant’s page.
2. Tap **Record payment**.
3. Choose the month or months covered.
4. Enter the amount and payment method.
5. Save.
6. The app updates the amount still due.

### Add a one-night guest

1. Tap **Add stay**.
2. Enter the guest’s name and phone number.
3. Choose check-in and checkout dates.
4. Select an available room or bed.
5. Review the calculated charge.
6. Enter the amount received and save.
7. The space appears as occupied for those dates.

### Record a hostel grocery expense

1. Tap **Add expense**.
2. Choose the hostel.
3. Select **Groceries**.
4. Enter the amount, date and optional note.
5. Save.
6. The expense appears in the hostel’s monthly report.

### Close a tenancy and return a deposit

1. Open the tenant’s page and tap **Move out**.
2. Choose the move-out date.
3. Review any rent due and the deposit held.
4. Add deductions with reasons, if any.
5. Enter the amount returned and save.
6. The unit becomes available and the deposit record is updated.

## 19. Important rules and edge cases

- A unit cannot have two active monthly tenants at the same time.
- A bed or room cannot have overlapping hostel stays.
- The owner can record a partial rent payment.
- A payment covering several months must show which months it covers.
- A deposit is not rent income.
- Advance rent must be linked to the future month or stay it covers.
- A vacant unit can still have bills and repair expenses.
- An expense can be assigned to a whole property or a specific unit.
- A tenant who moves out should remain in the history; deleting them must not erase past payments.
- If a guest extends their stay, the app must check whether the room or bed is available for the added dates.
- If the owner changes a rent amount, earlier rent records must keep their original amounts.
- The app should show the selected month clearly in every report.

## 20. First version priorities

### Must have

- Add buildings, godowns, units, floors and hostel rooms
- Optional bed-level hostel tracking
- Add tenants and guests
- Monthly rent schedules and dues
- Daily and monthly hostel stays
- Occupancy and availability tracking
- Record payments, including partial payments
- Track refundable deposits and refunds
- Record property expenses, including vacant-property costs
- Home screen with due, paid, expense and vacancy summaries
- Monthly and per-property reports

### Good to add soon after

- Receipt photos
- PDF and spreadsheet export
- Phone notifications
- Recurring bill reminders
- Staff access with limited permissions
- Multi-language support
- Backup and restore

## 21. Success measures

The app is working well if the owner can:

- See unpaid rent for the current month in one place.
- Find an available hostel room or bed without checking a notebook.
- Add a short stay without creating a booking conflict.
- See how much deposit is held and how much has been returned.
- See the costs of vacant houses and rooms.
- Review a property’s monthly income and expenses in a few taps.

## 22. Acceptance checklist for the first release

- A new property can be created with units, floors, rooms or beds.
- A monthly tenant can be added with rent, a due day and a deposit.
- Rent due appears in the correct month and updates after full or partial payment.
- A hostel guest can be booked for specific dates at a daily rate.
- The app prevents overlapping stays for the same room or bed.
- Checkout updates availability and records any remaining payment or deposit refund.
- Expenses can be recorded against a property or a specific unit, including when vacant.
- The monthly summary shows rent due, money received, expenses and deposits separately.
- Past payment and expense records remain visible if a tenant moves out.

This structure keeps the daily work simple while covering the main risks: missed rent, unclear hostel availability, untracked short stays, deposit confusion and expenses on vacant properties.

## Hostel flats with named areas

For a 1BHK or 2BHK hostel, choose **Flats with named areas**. Add the flat number, then name its sleeping areas, such as Hall, Bedroom 1, Bedroom 2 or Kitchen. Each area has its own beds and vacancy count. Individual-room hostels can use **Whole room** or **Individual beds**. Booking and selected-date availability will use the specific area and bed for flat hostels.
