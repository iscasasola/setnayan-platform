## 2027-01-02 · feat(offers): a discount that depends on the event date waits for the exact day

- An early-bird or season discount counts once the hosts have picked the exact day. With a month, a year or date options it is shown, not applied: in the quote maker, on a dropped offer and on the shop page.
- Both sides read a calm line that says so. When the day is picked, the offer counts for that day.
- A last-minute charge on a service card waits for the exact day too, and the quote maker says so. The "recommends N months" note speaks only when even the last day the month can be is too near. The supplier search reads the same.
- The day is asked again when a quote is sent and when a dropped offer is applied. A quote already sent keeps its price.

- A quote that is put back after it could not be sent keeps its offer's name and, without an exact day, asks the shop to check the last-minute charge and the discount.
- The chat's two offer cards use the exact day the page already knows, on both sides.

SPEC IMPACT: None
