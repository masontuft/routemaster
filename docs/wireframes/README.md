# Wireframes

Low-fidelity wireframes of the main screens, drawn from the EJS views in `src/views/`. They show layout and content, not final styling, and every name, address and number in them is a placeholder. They are not screenshots and no test keeps them current. The visual direction is in [ADR 0006](../adr/0006-ui-style-and-palette.md), and the full process behind these screens is in [customer-lifecycle.md](../process/customer-lifecycle.md).

## Screen Flow

```mermaid
flowchart TB
  subgraph Public
    direction LR
    Home["Home"] --> Sched["Schedule"] --> Date["Choose a Date"] --> Thanks["Request Received"]
  end
  subgraph Staff1["Staff: reach out"]
    direction LR
    Import["Import (owner)"] --> Areas["Areas & Days"] --> Rebook["Rebooking"] --> Msg["Messenger Batch"]
  end
  subgraph Customer
    direction LR
    Link["Personal Link"] --> Mine["My Requests"] --> Detail["Request Detail"]
  end
  subgraph Staff2["Staff: plan the day"]
    direction LR
    Requests["Requests"] --> Board["Day Board"] --> Routes["Route Builder"]
  end
  Public -- new request --> Staff2
  Staff1 -- text with link --> Customer
  Customer -- picked day --> Staff2
```

## Public and Customer Screens

### Home

![Home page with a hero, two buttons and four cards](home.svg)

### Schedule Service

For a visitor with no account. A visitor the app cannot match goes to the staff Needs Review queue.

![Two step scheduling form: who you are, then service and date](schedule.svg)

### My Requests

![Customer request list and the confirm-your-day step](my-requests.svg)

## Staff Screens

The pink tab marks the current step in the staff workflow bar. The Import tab and Admin menu appear for the owner only.

### Staff Dashboard

![Counts by status, this month's numbers and the Needs Review list](staff-dashboard.svg)

### Import Preview

Nothing is saved until the owner confirms.

![Preview of what a spreadsheet import would create and skip](import-preview.svg)

### Areas and Service Days

![Month calendar with areas assigned to days](areas.svg)

### Rebooking

![Three steps: service days, choose customers, make links](rebooking.svg)

### Messenger Batch

![Delivery report for one batch of texts](messenger-batch.svg)

### Day Board

![Waiting requests with checkboxes and the booked list](day-board.svg)

### Route Builder

![Find map points, build the route and see ordered stops](route-builder.svg)
