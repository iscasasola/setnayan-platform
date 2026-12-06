// The words under the phone in prototype.html: what it is, what was placed differently, and the questions. Kept short.
export const PROTO_NOTES = `<div class="pnotes">
<h2>What this is</h2>
<ul>
<li>Every part is in, working. <b>Admin:</b> Focus | Full, with Work · Money · People · Catalogue · Insights and Setup under the photo. <b>User</b> (a visitor, a guest): the front page, Features, Suppliers, Pricing, Articles, Help, the one sign-in door, Start an event, the one sample event, the guest's Event Hub, the links people receive, pay and receipts. <b>Host:</b> the event's five tabs Today · Guests · Suppliers · Hub · Memories with Chat on the top bar, and My Home (Home · People · Memories · Discover). <b>Supplier:</b> Today · Clients · Service cards · Shop · Portfolio, with chats and the photo menu.</li>
<li>Every page behind a tab opens on top of it, as a half-height panel or a full-screen tool, and closes back to the same tab.</li>
<li>Each tab is built from the shipped page and its approved drawing, with the house pieces. Nothing is redesigned. Forms take typing, switches switch, lists add, search and undo.</li>
<li>One sample event runs through every tab. Its own money (budget, quotes, payments) is sample data, with a dotted underline. A Setnayan price is never typed: it reads "₱ —".</li>
<li>Six pages stay full pages, as in the build: Event Details, one of its fields, the send-invites run, Prints, an open chat, and the live-stream control room. They have Back.</li>
<li>The same sample world runs through both sides: the host's event booked the supplier's shop, so the two chats and the two sets of numbers agree.</li>
<li>Public pages and the guest's Event Hub are light only, as shipped: the Dark switch leaves them as they are. A guest never signs in.</li>
<li>Admin is monochrome with no glow, as the house standard says.</li>
</ul>
<h2>Placed differently from the site map, and why</h2>
<ul>
<li><b>Today:</b> Documents, Recent activity, Close out the day, Refer and Nikah open from one added card, "Also in Today". The approved Today has no door to them; the shipped page reaches them from elsewhere.</li>
<li><b>Guests:</b> Check-in, Souvenirs and Tea ceremony open from ⚙. Nudge is a second full page beside the send-invites run. March, Map, Show and sort, and the 3D room are extra panels the shipped tab already has.</li>
<li><b>Suppliers:</b> "All categories" opens the Categories panel. Each booked supplier has one workspace and one chat. The new-dispute and after-the-event forms are steps inside their panels.</li>
<li><b>Hub:</b> no "Hub" title, as its approved drawing has none. The wax seal is the last step of Save the Date.</li>
<li><b>Hub › Tools:</b> Prints has no price and no Order, because the shipped page sells nothing; orders open from Event services. Seven retired or switched-off pages are left out (Music Maker, Patiktok and the old live-stream setup).</li>
<li><b>Memories:</b> Kept alive, Memory lane, Photos to Drive and Download all open from ⚙; Story Assignments opens from Kept alive.</li>
<li><b>My Home:</b> the bell opens the full notifications list. Your Chapters opens from ⚙ › Your story. Search is a view on Discover.</li>
<li><b>Supplier Today:</b> "Open another shop" is a fourth row of the photo menu. The quote maker and its versions are steps inside the chat's ＋ tray.</li>
<li><b>Supplier Clients:</b> a client's record and the mood board are full-screen. Booking fees, Contracts and Disputes open from ⚙ › Money. The record shows one fold at a time through a dropdown.</li>
<li><b>Supplier Service cards:</b> a row opens the card maker directly; "Their work" opens from the maker.</li>
<li><b>Supplier Shop:</b> no "Shop" title, as drawn on 1 Dec. Your details opens from the pencil beside the shop's name. Lines and Repertoire sit in More tools.</li>
<li><b>Supplier Portfolio:</b> built to what the shipped page does (add photos, move to a group, put on the page, send to a chat). It has no album-making, because the shipped page has none.</li>
<li><b>Sign in:</b> one door. Create an account, "How should we call you?", forgot and reset are its steps. Features' Tagalog page is a language switch on Features.</li>
<li><b>Pricing:</b> the pricing quiz is gone (owner, 6 Dec); its address forwards to Pricing. The three directory addresses by event, category and city are the directory's three dropdowns.</li>
<li><b>Supplier shop page:</b> Compare follows the approved 23 Nov phone drawing, not the shipped table. The guest review opens from the shop's Reviews, marked prototype only.</li>
<li><b>Footer:</b> it adds Articles and For coordinators; Papic and Logo Maker open Features; "Our story" forwards to About, whose Tagalog page is a switch. The short invite link (<code>/i/[slug]</code>) is one supplier inviting another, so it lands in the supplier console, not the Event Hub.</li>
<li><b>Sample event:</b> one page, with doors into the host's event, the guest's Event Hub, the Papic camera (5 demo credits shared by both phones, each photo saved to the phone, no pop-up) and the 3D room. The old try-it pages open these.</li>
<li><b>Guest's Event Hub:</b> the pass is its own sheet ("Your ticket"); the print address is the printed keepsake, as shipped. "Everyone's photos" is the shared pool; credits show on the camera. The venue address is the 3D room; map and directions sit on Home. Screens at the venue open from a prototype-only row on Me.</li>
<li><b>Links people receive:</b> one look for every link with a code. Joining ends in My Home. After paying, the receipt opens. Each link has a prototype-only switch to show its "ended" state.</li>
<li><b>Admin Focus:</b> no bottom bar. Each money or papers count opens its oldest card; the ask box answers in place.</li>
<li><b>Admin Work:</b> one Kind dropdown holds All, every queue, and Messages (help messages with the supplier-demo inquiries). The Refunds and Payouts tiles open the payment approval card. "Unlock for couple" shows only once every flag is resolved.</li>
<li><b>Admin Money:</b> four views, each with one dropdown: To approve, Records (receipts folded in), Prices, Offers &amp; gifts. The drawing's words are used: "Fees owed", "Badges &amp; seals".</li>
<li><b>Admin People:</b> one picker over Look up, Papers and Ties. A paper is approved or rejected on the shop's Three papers card; the ID documents page only views. The shop editor opens from an unclaimed shop, as shipped.</li>
<li><b>Admin Catalogue:</b> three views, each with one "What" dropdown: Services, Studio, How the app finds things. The Screens map sits inside the Entity map as a pill. Patiktok is left out (switched off).</li>
<li><b>Admin Insights:</b> one dropdown; it adds four of the shipped page's own sections (Problems, Slow loads, Browser blocks, Interconnections). Charts are grey blocks; one measured number shows the honest "Couldn't read" state.</li>
</ul>
<h2>Not real here, said plainly</h2>
<ul>
<li>Totals do not add up again after you type a payment or a target. The numbers shown are the sample's.</li>
<li>The plan limits on the supplier's Plan panel are copied from the shipped limits file as it stood on 6 Dec. They are not promises; the build reads them.</li>
<li>Nothing is saved: a reload starts over. The room in 3D, the camera and the photos are grey blocks.</li>
<li>Suppliers: "Your set", Compare and sort from the approved 3 Dec drawing are not built here yet. "To pay" does not change after "Lock this deal".</li>
<li>Supplier Clients: only "Show" filters the list; the other filters change nothing here. Supplier Today asks to confirm a reservation fee that the host's side shows as paid.</li>
<li>Supplier shop story is an Ultra tool; the sample shop is Pro. A guest review needs door check-in; the sample event is still six days away. Both are shown anyway.</li>
<li>The pay page's "Check again" stands in for its automatic check. The Papic order link is switched off in the shipped app.</li>
<li>Admin: a status change has no Undo here (removals do). The person record has no sign-in method, because the shipped page has none. The Secrets view follows the approved drawing; the shipped page was not read. Keys are never shown.</li>
<li>Guest import is drawn open; the shipped page is closed until its date. Bulk select on Guests is not drawn.</li>
</ul>
<h2>Questions for the owner (yes or no)</h2>
<ol>
<li>Today gets one card, "Also in Today", holding Documents, Recent activity, Close out the day, Refer and Nikah. Keep it?</li>
<li>Guests: Hosts, Sponsors and "Who is here" sit as rows under "Needs you". OK?</li>
<li>Memories: the door to Kept alive sits in ⚙. OK?</li>
<li>Hub carries no "Hub" title, as drawn on 1 Dec. Keep it without one?</li>
<li>Suppliers: should "to pay" count every payment that is due, not only reservation fees?</li>
<li>Supplier Service cards: should a row open the card maker directly, with no Edit · Share step first?</li>
<li>Supplier Portfolio: should suppliers be able to make and rename albums and caption photos? The shipped page cannot.</li>
<li>Supplier photo menu: keep "Open another shop" as its fourth row?</li>
<li>Front page: keep the shipped line "No fake reviews. No paid stars. Ever."? It reads like a promise.</li>
<li>Sample event: should it also open the host's event, not only the guest views it shows today?</li>
<li>Guest's Event Hub: should Me show "Leave this event" when the guest has no account?</li>
<li>Pricing: call the first host plan "Free", not the shipped "Free Event"?</li>
<li>Articles: add the search the drawing has? The shipped page has none.</li>
<li>A seat, camera, order or claim link names no event today. Should the one link look name who sent it?</li>
<li>Footer: keep the Data Protection Officer's email address in it?</li>
<li>Admin Insights: keep the Offline daemon view hidden until the daemon is live?</li>
<li>Admin Work: keep the Payouts tile, though the shipped app gives it no new work?</li>
<li>Admin Work: show "Unlock for couple" only once every flag is resolved?</li>
<li>Admin Catalogue: keep the Screens map inside the Entity map?</li>
<li>Admin Catalogue: remove Patiktok from Studio for good?</li>
<li>Admin People: Show &amp; sort only shows (the shipped page has no sort). OK?</li>
<li>Admin Money: payout amounts and revenue lines depend on Setnayan's fee, so they read "₱ —". OK?</li>
</ol>
</div>`;
