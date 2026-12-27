## 2026-12-27 · fix(event-hub): the Camera door says "Needs internet" when it cannot open

- Opening the Papic camera goes through our server. When the server was asked and gave no answer, the Camera door and the other Papic doors on the Event Hub grey out, say "Needs internet", and open again by themselves. A slow line that still answers keeps them open.
- A press asks first, for 2.5 seconds at most, and goes on when the server answers. An answer that comes later than that lets the presses of the next minute through.
- The Camera door shows how many photos wait on this phone. It says that photos taken with the phone's own camera can be added later, only on the event's day and only while the hosts allow adding photos.
