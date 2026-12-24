### Fixed: the admin's search says an order's state and a service's name in words

Searching a payment code from Focus answered "SETNAYAN_AI · awaiting_payment", and a service "filipiniana_maria_clara · Taxonomy leaf". The rows now read "Order · Awaiting payment" and "Filipiniana Maria Clara · Service in the catalogue". Guard: `lib/ugat/a-search-row-speaks-plainly.test.ts`.

SPEC IMPACT: None.
