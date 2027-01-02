'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crosshair, Info, MapPin } from 'lucide-react';

import { addressFromPin } from '@/lib/pin-address';
import { actionButtonClass } from '@/components/action-button-class';
import { pinConfirmCopy } from '@/lib/pin-confirm-copy';

import { detectShopCity, locateShopAddress } from '../city-actions';
import { askLocationOnce } from '@/lib/location-ask';
import { ActionButton } from '@/components/action-button';
import { LOOKUP_FAILED_LINE, locatedCity } from '@/lib/open-shop-place';
import { regionForCity } from '@/lib/regions';
import { mapControlsLeaveTabOrder } from '@/lib/map-controls-leave-tab-order';

type LeafletModule = typeof import('leaflet');
type LeafletMap = import('leaflet').Map;
type LeafletMarker = import('leaflet').Marker;

/** L.divIcon sidesteps Leaflet's default marker-icon URL breaking under bundlers —
 *  the same reason My Shop's pin picker uses one. */
function pinIcon(L: LeafletModule) {
  return L.divIcon({
    className: '',
    html:
      '<div style="width:16px;height:16px;border-radius:50%;background:#C24E25;' +
      'border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25),0 1px 4px rgba(0,0,0,.35)"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

/** Metro Manila. Only the opening view — never submitted as the vendor's pin. */
const DEFAULT_CENTER: [number, number] = [14.5995, 120.9842];

/**
 * "Where are you?" — TYPE the address, the pin follows, the city fills itself in.
 *
 * Owner 2026-08-10, in two passes. First: *"city should be the exact map
 * location. which will provide their city."* — free text alone is how a
 * marketplace ends up with "QC", "Quezon city" and "Q.C." as three places. Then:
 * *"for the address. we want them to just type their address so it will show on
 * the pin."*
 *
 * 🔑 THE SECOND INSTRUCTION FLIPPED THE ENTRY POINT, AND IT IS THE RIGHT WAY
 * ROUND. Finding your own shop by panning a map at 375px is fiddly; a vendor
 * knows their address by heart. So the ADDRESS BOX IS THE PRIMARY CONTROL — type
 * it, the map catches up, and the city comes out of the same lookup. The pin
 * stays draggable because a geocoder lands on the street, not the unit.
 *
 * RULE 0 — the grammar here is lifted from the shipped `HqAddressControl`
 * (`vendor-dashboard/shop/_components/editable-row.tsx`): the same Leaflet
 * dynamic import so it never runs during SSR, the same `divIcon` (Leaflet's
 * default marker URL breaks under bundlers), the same drag-and-click-to-move
 * marker. What is NOT reused is the component: it reads `data.hq_latitude` off
 * an existing profile row and calls the My Shop save action — and a vendor here
 * has no row yet. Copying the mechanics is the reuse; importing it would have
 * meant inventing a profile to feed it.
 *
 * ── THE CITY IS AUTHORITATIVE, THE PIN IS A CONVENIENCE ─────────────────────
 * `location_city` is what the marketplace actually filters on; the coordinates
 * are extra precision. So the text input keeps `name="location_city"` and stays
 * editable, and the pin only ever WRITES INTO it. A vendor can:
 *   • drop a pin and accept what comes back, or
 *   • drop a pin and correct the wording.
 * Both submit the same field.
 *
 * ⚠ THIS PARAGRAPH USED TO SAY THE PIN WAS OPTIONAL — *"or ignore the map
 * entirely and type their city … the map cannot lock anyone out"*. **Owner
 * reversed it 2026-08-10: a pin is REQUIRED, and confirming it is what
 * completes the step.** Corrected here rather than added below it, because a
 * file that states a rule at the top and contradicts it further down gets read
 * from whichever half you land on first.
 *
 * The old paragraph's REASON was sound and is answered rather than ignored:
 * Nominatim's rural Philippine coverage really does miss, so a mandatory pin
 * must never depend on the geocoder succeeding. It does not — tapping the map
 * always places a pin, and the confirmation card now appears for ANY pin, named
 * or not. The city box also stays editable, so a lookup that returns a province
 * can still be corrected by hand.
 */
export function CityPin({
  defaultCity,
  defaultAddress = '',
  active = true,
  error = null,
  sideSlot = null,
  onConfirmedChange,
  onPendingChange,
  onAddressChange,
  located = false,
  onLocationChange,
}: {
  defaultCity: string;
  /**
   * 📍 "WHERE ARE YOU LOCATED?" — step 1 of `/open-shop` (owner 8 Dec 2026: *"this must identify cities around the world.
   * states, region. or exact pin of their address"* · *"we already have this designed before. on how Where are you
   * located"*). The same flow, opted in, so Today's address editor (`paper-upload-place.tsx`) is unchanged:
   *   · the lookup is WORLDWIDE (`locateShopAddress(q, { anywhere: true })`): a city, a province or state, a region,
   *     a country or an exact address — Philippine places first; after a 700 ms pause or on Enter (Enter never moves
   *     the step on from this box);
   *   · the field is ONE LINE until there is a place (or "Use my location", a miss, a failed lookup) — then the map
   *     opens under it with the pin;
   *   · for an AREA the card asks "Are you located in {place}?"; for an address or a dropped pin, "Is this your
   *     address?", as it ships;
   *   · it posts the confirmed city (`locatedCity`), its region (`hq_region`), country and point — and `hq_address`
   *     only for an address or a pin, never the words of an area;
   *   · a FAILED or refused lookup says so (`LOOKUP_FAILED_LINE`) and the typed words are kept, so an outage never
   *     blocks a shop from opening.
   */
  located?: boolean;
  /** What the step gate needs, every time it changes: is a pin down, did they say yes, and the city that will post. */
  onLocationChange?: (s: { hasPin: boolean; confirmed: boolean; city: string }) => void;
  defaultAddress?: string;
  /** The step's refusal (pin · "Yes" · city), drawn in the step's own line under the map — never a top banner. */
  error?: string | null;
  /**
   * 🪟 At ≥768 the wizard hands in its right-hand column, and "Is this your address?" opens THERE, beside the map
   * where the eye already is (owner 2026-11-06, "SUPPLIER SIGN-UP REDESIGN APPROVED" — the owner never saw the small
   * confirm card on desktop). Null on a phone: the card sits under the map.
   */
  sideSlot?: HTMLElement | null;
  /** The confirmed city (or null when the pin moves / nothing is confirmed) — the wizard's "at a glance" and button. */
  onConfirmedChange?: (city: string | null) => void;
  /** True while "Is this your address?" waits for an answer — the wizard turns its right column into that pane. */
  onPendingChange?: (pending: boolean) => void;
  /** What is in the address box — parked with the draft so a reload brings it back. */
  onAddressChange?: (address: string) => void;
  /**
   * True once this step is the one on screen. Belt AND braces with the
   * ResizeObserver: a ResizeObserver fires on a SIZE change, and while that does
   * happen when `display:none` lifts, relying on it alone makes the map's
   * correctness depend on an observer firing at the right moment in a browser we
   * have not tested. This is the explicit signal — when the step becomes
   * visible, re-measure.
   */
  active?: boolean;
}) {
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const [address, setAddress] = useState(defaultAddress);
  const [city, setCity] = useState(defaultCity);
  const [locating, setLocating] = useState(false);
  /** "Use my location" was refused or could not answer (A9) — one line under the map says what to do instead. */
  const [locationRefused, setLocationRefused] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  /**
   * What the lookup PROPOSED, and whether the vendor has agreed to it.
   *
   * Owner 2026-08-10: *"once i place the map, maybe we can ask if they are
   * located in x city and to accept."* — after they pressed Enter, the form
   * submitted and the shop was created before they could see whether the
   * address was even right.
   *
   * So a machine guess is now a PROPOSAL, not a decision. `proposed` holds what
   * the geocoder found; `confirmed` is the vendor saying yes. Any new lookup or
   * pin drag clears the confirmation, because it is a different place.
   */
  const [proposed, setProposed] = useState<{ city: string; address: string; area?: string | null } | null>(null);
  /** `located`: the lookup itself failed or was refused (≠ nothing matched) — the typed words may then be kept. */
  const [failed, setFailed] = useState(false);
  /** `located`: the PSGC region of the place (`hq_region`) — from the match, or the city → region resolver for a pin. */
  const [region, setRegion] = useState<string | null>(null);
  /** `located`: Enter asks at once instead of after the pause. */
  const [lookNow, setLookNow] = useState(0);
  const immediate = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  const raf2 = useRef<number | null>(null);
  /**
   * Set when WE wrote the address box, so the type→pin effect skips that one
   * change. Without it, filling the box from a tapped pin re-geocodes the text
   * we just derived from that pin and moves the pin to wherever the geocoder
   * lands — a vendor watching their own pin drift away from the spot they
   * tapped, for no reason they can see.
   */
  const echo = useRef(false);
  /**
   * Which pin-resolution is the current one.
   *
   * Every path that moves the pin bumps this before awaiting. A reply that
   * comes back for an older pin finds its number stale and writes nothing —
   * otherwise a slow answer for the spot they tapped first overwrites the spot
   * they tapped second, and the card ends up describing a place the pin is no
   * longer on.
   */
  const resolveSeq = useRef(0);
  /**
   * True when the address in the box was written by US from a pin, rather than
   * typed by the vendor.
   *
   * 🔑 IT DECIDES WHO OWNS THE TEXT. What a vendor typed is theirs and is never
   * overwritten. What we derived from a pin belongs to that pin — so when the
   * pin moves, it has to move with it. Without this, tapping a second spot left
   * the FIRST street in the box while the card below showed the second one and
   * the second one's coordinates were saved: two different addresses on screen
   * at once, and a shop filed with a street that does not match its pin. That
   * pair is exactly what a reviewer holds against the Mayor's Permit later.
   */
  const addressIsOurs = useRef(false);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  /**
   * ISO-3166 alpha-2 of whatever the pin resolved to.
   *
   * Recorded rather than assumed: the geocoder has always returned it and the
   * app has always discarded it, so "this vendor is in the Philippines" has
   * been true only because the lookups are restricted to PH. Captured now,
   * while one value is correct, so opening a second country is a value flowing
   * through rather than a schema change under live data.
   */
  const [country, setCountry] = useState('');
  const [detecting, setDetecting] = useState(false);
  /** "Use my location" is waiting for the phone's answer — the map says so while it waits. */
  const [asking, setAsking] = useState(false);
  const [missed, setMissed] = useState(false);

  const setCityValue = (next: string) => setCity(next);

  /** Move the map to a resolved point without re-asking the geocoder (a country is seen whole, a street close up). */
  const showOnMap = (lat: number, lng: number, zoom = 16) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    map.setView([lat, lng], zoom);
    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: pinIcon(L) });
      marker.on('dragend', () => {
        const q = marker.getLatLng();
        void resolve(q.lat, q.lng);
      });
      marker.addTo(map);
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    setPin({ lat, lng });
  };

  /** Move the marker and, when the vendor placed it, resolve the city. */
  const placePin = (lat: number, lng: number) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: pinIcon(L) });
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        void resolve(p.lat, p.lng);
      });
      marker.addTo(map);
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    void resolve(lat, lng);
  };

  const resolve = async (lat: number, lng: number) => {
    const seq = (resolveSeq.current += 1);
    setPin({ lat, lng });
    // ── CLEARED SYNCHRONOUSLY, BEFORE ANYTHING IS AWAITED ────────────────────
    // 🔴 THIS USED TO RUN *AFTER* THE LOOKUP, AND THAT WAS A LIVE DEFECT I
    // SHIPPED. `setPin` is synchronous, so the confirmation card appeared the
    // instant the map was tapped — with the PREVIOUS answer still in it, and
    // its button live. Tap "Yes, that's right" in that second or two on mobile
    // data and the green tick appeared, then vanished on its own when the
    // lookup landed and ran `setConfirmed(false)` over the top. Press "Open my
    // shop" in between and you were refused with *"Check the address on the
    // map, then tap Yes, that's right"* — about a button you had just pressed,
    // with nothing on screen explaining it.
    //
    // 🔑 MOVING THE PIN VOIDS THE OLD AGREEMENT AND THE OLD CARD AT THE SAME
    // INSTANT IT MOVES THE PIN. A confirmation is about a place; the moment the
    // place changes there is nothing left to have agreed to, and leaving either
    // one standing for the length of a network round trip is what let a
    // stale question be answered.
    setConfirmed(false);
    setProposed(null);
    setDetecting(true);
    setMissed(false);
    try {
      const r = await detectShopCity(lat, lng);
      // A newer pin was dropped while this was in flight — that one owns the
      // card now.
      if (seq !== resolveSeq.current) return;
      // An empty city is a MISS, not an answer. Blanking a city the vendor
      // already typed because a rural pin resolved to nothing would take away
      // work they did — so on a miss the existing value stands and we say so.
      if (r.city) setCityValue(r.city);
      else setMissed(true);
      // ── A PIN WITH NO ADDRESS IS NOT WHAT WAS ASKED FOR ───────────────────
      // Owner 2026-08-10: *"we just want them to pin the address so we can
      // verify with their documents when they send it after."* A vendor who
      // taps the map instead of typing was submitting coordinates and a city
      // and NO address — so the reviewer holding a Mayor's Permit had a dot on
      // a map and a city name to check a full street address against. The
      // lookup already knows the street; write it down.
      //
      // Only when the box is EMPTY. Whatever the vendor typed is their own
      // words for their own address, and a geocoder's phrasing does not get to
      // replace it.
      setAddress((current) => {
        const next = addressFromPin(current, r.address, addressIsOurs.current);
        if (next === null) return current;
        echo.current = true;
        addressIsOurs.current = true;
        return next;
      });
      // (`confirmed` and `proposed` were already cleared above, before the
      // await — clearing them again here is what created the race.)
      setProposed(r.city || r.address ? { city: r.city, address: r.address } : null);
      if (r.country) setCountry(r.country);
      // A pin's region: the canonical city → region resolver, Philippine pins only — null when it does not know.
      setRegion((r.country || country) === 'PH' && r.city ? regionForCity(r.city) : null);
    } catch {
      if (seq === resolveSeq.current) setMissed(true);
    } finally {
      // Only the current resolution may take the spinner down. An older one
      // finishing late would clear it while the newer lookup is still running,
      // and the card would open on an answer that has not arrived.
      if (seq === resolveSeq.current) setDetecting(false);
    }
  };

  // ── TYPE → PIN ─────────────────────────────────────────────────────────────
  // Debounced, because every keystroke would be a request to a free service with
  // a 1 req/sec policy. Guarded by `live` so a slower answer for an earlier
  // address cannot overwrite a newer one — otherwise typing "Banawe" then
  // "Banawe Street QC" can settle on the pin for "Banawe".
  useEffect(() => {
    if (echo.current) {
      echo.current = false;
      return;
    }
    const q = address.trim();
    const wait = immediate.current ? 0 : 700;
    immediate.current = false;
    if (q.length < (located ? 2 : 3)) {
      setNoMatch(false);
      setFailed(false);
      return;
    }
    let live = true;
    setLocating(true);
    setNoMatch(false);
    setFailed(false);
    const t = setTimeout(() => {
      locateShopAddress(q, located ? { anywhere: true } : undefined)
        .then((r) => {
          if (!live) return;
          if (r.lat != null && r.lng != null) {
            showOnMap(r.lat, r.lng, r.zoom);
            // An empty city is a MISS, not an answer — blanking one the vendor
            // already typed because a rural address resolved without a
            // municipality would take away their work.
            if (r.city) setCityValue(r.city);
            // A new place means the old agreement no longer applies.
            setConfirmed(false);
            setProposed({ city: r.city, address: r.address, area: r.area ?? null });
            if (r.country) setCountry(r.country);
            setRegion(r.region ?? null);
            // An AREA's words ("quezon") are a query, not an address: a pin dragged from here may name its street.
            if (located && r.area) addressIsOurs.current = true;
          } else if (located && r.failed) {
            setFailed(true);
          } else {
            setNoMatch(true);
          }
        })
        .catch(() => {
          // A thrown action is a failed lookup, not a miss — on the door the typed words are kept (`located`).
          if (live) (located ? setFailed : setNoMatch)(true);
        })
        .finally(() => {
          if (live) setLocating(false);
        });
    }, wait);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // `showOnMap` and `setCityValue` are stable for this component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, lookNow]);

  // 📍 `located`: one line until there is something to show on the map — a place found, a pin, "Use my location", or a
  // miss / failed lookup (both offer the pin). The map is mounted all along (Leaflet needs its node); when it is shown
  // it re-measures and puts the pin back in view.
  const showMap = !located || Boolean(pin) || asking || noMatch || failed;
  useEffect(() => {
    if (!located || !showMap) return;
    const a = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      map.invalidateSize();
      const at = markerRef.current?.getLatLng();
      if (at) map.setView(at, map.getZoom());
    });
    return () => cancelAnimationFrame(a);
  }, [located, showMap]);

  // Re-measure on becoming visible. Two frames, deliberately: the first runs
  // before the browser has finished laying the panel out, so a single
  // invalidateSize can still measure the old zero size.
  useEffect(() => {
    if (!active) return;
    const a = requestAnimationFrame(() => {
      mapRef.current?.invalidateSize();
      const b = requestAnimationFrame(() => mapRef.current?.invalidateSize());
      raf2.current = b;
    });
    return () => {
      cancelAnimationFrame(a);
      if (raf2.current) cancelAnimationFrame(raf2.current);
    };
  }, [active]);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      const mod = await import('leaflet');
      const L: LeafletModule = (mod as unknown as { default?: LeafletModule }).default ?? mod;
      if (cancelled || !mapDivRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapDivRef.current, {
        center: DEFAULT_CENTER,
        zoom: 11,
        // A form is a scrolling surface. Scroll-zoom would hijack the page the
        // moment a thumb passes over the map — the single most common complaint
        // about an embedded map inside a form.
        scrollWheelZoom: false,
        attributionControl: true,
      });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);
      // ⌨ One Tab stop: the map (arrows pan, + / − zoom); its corner links leave the Tab order (MASTER-PLAN A2).
      mapControlsLeaveTabOrder(map.getContainer());
      map.on('click', (e: { latlng: { lat: number; lng: number } }) => {
        placePin(e.latlng.lat, e.latlng.lng);
      });
      mapRef.current = map;

      // ── 🔴 A MAP BORN INSIDE A HIDDEN PANEL HAS NO SIZE ────────────────────
      // All four steps are always mounted; step 4 is `display:none` until the
      // vendor reaches it. Leaflet measures its container ONCE at creation, so a
      // map created at 0×0 keeps believing it is 0×0 — tiles never paint, the
      // pin never appears, and moving the view does nothing visible. To the
      // vendor that is "the map does not update as I type", with no error to
      // explain it.
      //
      // The shipped My Shop picker already solves this with a ResizeObserver
      // (`vendor-dashboard/shop/_components/editable-row.tsx`); this copies that
      // fix rather than inventing one. It fires when the panel stops being
      // hidden, which is the exact moment the size becomes real.
      if (typeof ResizeObserver !== 'undefined' && mapDivRef.current) {
        ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
        ro.observe(mapDivRef.current);
      }
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Mount-only: Leaflet owns the DOM node from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const useMyLocation = () => {
    setLocationRefused(false);
    setAsking(true);
    setDetecting(true);
    askLocationOnce(
      ({ lat, lon }) => {
        setAsking(false);
        mapRef.current?.setView([lat, lon], 15);
        placePin(lat, lon);
      },
      // Denied or unavailable: the person can still type the address or drag the pin — and is TOLD so.
      // 🔇 This used to be silent (owner, the 2026-11-06 gate walk, A9): the button was pressed and nothing
      // happened, which reads exactly like a broken button. A refused permission is a choice, so the line says
      // what to do next, never "error".
      () => {
        setAsking(false);
        setDetecting(false);
        setLocationRefused(true);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  // What the confirmation card should say about the pin currently placed.
  // Derived here rather than inline so the rule is one tested decision instead
  // of a ternary that has to be read twice.
  const copy = pinConfirmCopy(proposed, address);
  /** `located` + an AREA match: the owner's own question, *"ask if they are located in x city and to accept"*. */
  const areaAsk = located && proposed?.area ? proposed.area : null;
  /** `located`: the city that posts — confirmed, or kept as typed only when the lookup failed (`locatedCity`). */
  const postedCity = locatedCity({ confirmed, city, failed, hasPin: Boolean(pin), typed: address });

  // The wizard reads the agreement too (its "at a glance" column and whether Continue is the primary action), so it
  // is told every time the agreement changes — never polled off the hidden input.
  useEffect(() => {
    onConfirmedChange?.(confirmed ? city.trim() || null : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callback is the parent's setter
  }, [confirmed, city]);
  const pending = Boolean(pin) && !confirmed && !detecting;
  useEffect(() => {
    onPendingChange?.(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callback is the parent's setter
  }, [pending]);
  useEffect(() => {
    onLocationChange?.({ hasPin: Boolean(pin), confirmed, city: located ? postedCity : city.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callback is the parent's setter
  }, [pin, confirmed, postedCity, city]);
  useEffect(() => {
    onAddressChange?.(address);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callback is the parent's setter
  }, [address]);

  // The one sentence over the map while something is being looked up (owner 2026-11-06: "a clear state while the
  // lookup runs"). The same words the status lines below always said.
  const busy = asking
    ? 'Asking your phone where you are…'
    : locating
      ? 'Finding it on the map…'
      : detecting
        ? 'Naming that spot…'
        : null;
  // 🏙 The City box appears only when the lookup cannot name the spot (prototype "Where you are"); otherwise the city
  // the pin resolved to rides in a hidden field and is SHOWN in the confirmation, where it is read.
  const askCity = Boolean(pin) && !detecting && !locating && (missed || !city.trim());

  /* ── "IS THIS YOUR ADDRESS?" — the step's own primary action (owner 2026-11-06) ──────────────────────────────────
     A geocoder's answer is a guess, and this one is about where the vendor's business physically is. Shown with the
     found address IN FULL, because "Quezon City" alone cannot tell you whether it found YOUR street; and "Yes, that's
     right" is a full-width primary button, not a small chip — the owner never saw the old one on desktop. The step
     cannot be passed until it is answered (`location_confirmed`, read by `locationStepError` in the browser AND on
     the server). Gated on the PIN, not the lookup: a spot the geocoder cannot name is still a pin the vendor can
     vouch for, so the card always has something to answer. */
  const confirmCard = (
    <div
      className="space-y-2.5 rounded-2xl border p-3.5"
      style={{ borderColor: 'var(--m-orange-3)', background: 'var(--m-orange-4)' }}
      data-open-shop-confirm=""
    >
      <h3 className="text-lg font-semibold leading-tight" style={{ color: 'var(--m-ink)' }}>
        {areaAsk ? (
          <>
            Are you located in <span data-open-shop-area="">{areaAsk}</span>?
          </>
        ) : (
          'Is this your address?'
        )}
      </h3>
      {/* 🔑 THE CARD MUST SHOW SOMETHING TO CHECK THE PIN AGAINST — `pinConfirmCopy` falls back to what the vendor
          typed, then to "We couldn't name that spot…", never to an empty card. An area's card IS the place in full. */}
      {areaAsk ? null : (
        <p className="text-sm leading-snug" style={{ color: 'var(--m-ink)' }}>
          {copy.detail ?? copy.question}
        </p>
      )}
      {copy.city && !areaAsk ? (
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
          <MapPin aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            Are you in <strong>{copy.city}</strong>?
          </span>
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => setConfirmed(true)}
        className={actionButtonClass('brand', { main: true, extra: 'w-full' })}
        data-open-shop-yes=""
      >
        <Check className="h-4 w-4" strokeWidth={2.25} aria-hidden />
        Yes, that&rsquo;s right
      </button>
      <p className="text-xs" style={{ color: 'var(--m-slate)' }}>
        {areaAsk ? 'Not quite? Type it again, or drag the pin to your spot.' : 'Not quite? Edit the address above or drag the pin.'}
      </p>
    </div>
  );

  return (
    <div className="space-y-2">
      {/* THE ADDRESS IS THE PRIMARY CONTROL (owner 2026-08-10). It leads because
          a vendor knows their address by heart and panning a map at 375px to
          find their own shop is fiddly. The map below is confirmation, not the
          way in. Its label ("Address") is the wizard's, tied by this id. */}
      <div className={located ? 'relative' : undefined}>
      <input
        id="open-shop-hq_address"
        // `located`: an area's words are a query, not an address — `hq_address` is posted below, only for an address
        // or a pin, once confirmed.
        name={located ? undefined : 'hq_address'}
        value={address}
        onChange={(e) => {
          // They are typing, so the text is theirs again and no pin may
          // overwrite it.
          addressIsOurs.current = false;
          // `located`: new words void the old yes — the city that posts must be the place on screen, not the last one.
          if (located) setConfirmed(false);
          setAddress(e.target.value);
        }}
        onKeyDown={
          located
            ? (e) => {
                // ⏎ Enter looks it up NOW (Nominatim's policy: on a pause or on Enter) — it never moves the step on.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                e.stopPropagation();
                immediate.current = true;
                setLookNow((n) => n + 1);
              }
            : undefined
        }
        maxLength={200}
        placeholder={located ? 'City, province, country or address' : 'Type your address'}
        className={located ? 'input-field pr-12' : 'input-field'}
        autoComplete="street-address"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'open-shop-err-location' : undefined}
      />
      {located ? (
        /* 📍 Inside the box (buttons live inside the box). data-asks-location: hidden inside the iPhone/Android app
           (DECISION_LOG 2026-10-19 (1)) — typing still finds the place. */
        <span className="absolute right-0.5 top-1/2 -translate-y-1/2">
          <ActionButton tone="neutral" quiet iconOnly icon={Crosshair} label="Use my location" onClick={useMyLocation} data-asks-location="" />
        </span>
      ) : null}
      </div>

      {locating ? (
        <span className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--m-slate-3)' }} aria-live="polite">
          Finding it on the map…
        </span>
      ) : located && failed ? (
        <span className="flex items-start gap-1.5 text-xs" style={{ color: 'var(--m-slate)' }} aria-live="polite" data-open-shop-lookup-failed="">
          <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          {/* Never "no such place": the LOOKUP failed (an outage, the per-IP budget). The typed words post as the city. */}
          {LOOKUP_FAILED_LINE}
        </span>
      ) : noMatch ? (
        <span className="flex items-start gap-1.5 text-xs" style={{ color: 'var(--m-slate)' }} aria-live="polite">
          <MapPin aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          {/* Not an error. Plenty of real Philippine addresses do not resolve —
              the vendor can drop the pin themselves and type the city. */}
          Couldn&rsquo;t find that — drop your pin on the map instead.
        </span>
      ) : null}

      <div className={showMap ? 'relative isolate overflow-hidden rounded-xl border' : 'hidden'} style={{ borderColor: 'var(--m-line)' }} data-open-shop-map="">
        <div ref={mapDivRef} className="h-[240px] w-full md:h-[320px]" />
        {/* 📍 data-asks-location: hidden inside the iPhone/Android app before
            first paint — it declares no location (DECISION_LOG 2026-10-19 (1));
            typing the address and tapping the map still place the pin. */}
        {/* `located` puts this inside the address box instead (above). */}
        {located ? null : (
        <button
          type="button"
          onClick={useMyLocation}
          data-asks-location=""
          className="absolute right-2 top-2 z-[402] inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-sm"
          style={{ background: 'var(--m-paper)', color: 'var(--m-ink)' }}
        >
          <Crosshair className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          Use my location
        </button>
        )}
        {busy ? (
          /* ⏳ THE LOOKUP-RUNNING STATE (owner 2026-11-06): the map dims and says what it is doing, so "still working"
             never looks like "nothing happened". */
          <div
            className="pointer-events-none absolute inset-0 z-[401] flex flex-col items-center justify-center gap-2 text-sm font-medium"
            style={{ background: 'color-mix(in srgb, var(--m-paper) 60%, transparent)', color: 'var(--m-ink)' }}
            aria-live="polite"
            data-open-shop-map-busy=""
          >
            {busy}
          </div>
        ) : !pin ? (
          <span
            /* F-W1-07 (walk 13 Nov, 390 px): the band sat ON the bottom edge, under Leaflet's "Leaflet | © OpenStreetMap"
               credit (bottom-right, drawn above every map layer), which covered the end of the sentence. The band now
               ends just above that credit line, so both read in full. */
            className="pointer-events-none absolute inset-x-0 bottom-[18px] z-[400] flex items-center justify-center gap-1.5 px-2 py-2 text-center text-xs font-medium"
            style={{ background: 'color-mix(in srgb, var(--m-paper) 92%, transparent)', color: 'var(--m-slate)' }}
          >
            <MapPin className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Type your address above, or tap the map to place your pin
          </span>
        ) : null}
      </div>

      {locationRefused && !pin ? (
        <span
          className="flex items-start gap-1.5 text-xs"
          style={{ color: 'var(--m-mulberry-deep)' }}
          aria-live="polite"
          data-location-refused=""
        >
          <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          Couldn&rsquo;t get your location — type your address or drag the pin.
        </span>
      ) : null}

      {/* The city is what the marketplace actually filters on. It rides with the pin's answer; a box to type it
          appears only when the lookup could not name the spot (or named it without a city). */}
      <input
        autoComplete="address-level2"
        type={askCity ? 'text' : 'hidden'}
        // `located`: the box is for typing a pin's city; what POSTS is `postedCity`, below.
        name={located ? undefined : 'location_city'}
        value={city}
        onChange={(e) => setCityValue(e.target.value)}
        maxLength={64}
        placeholder="City"
        className="input-field"
        aria-label="City"
      />

      {/* 🔑 NOT WHILE THE LOOKUP IS STILL RUNNING. The card used to appear the
          instant the map was tapped, showing the previous answer, with a live
          Yes button — so a fast tap answered a question that was never about
          this pin, and the agreement was overwritten a second later. Waiting
          for `detecting` to clear costs a second and removes the window
          entirely. The overlay above already says what is happening. */}
      {pin && !confirmed && !detecting ? (sideSlot ? createPortal(confirmCard, sideSlot) : confirmCard) : null}

      {confirmed ? (
        <span className="block space-y-0.5" data-open-shop-confirmed="">
          <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--m-sage-deep)' }}>
            <Check aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
            Location confirmed{city.trim() ? ` · ${city.trim()}` : ''}
          </span>
          {areaAsk ?? copy.detail ? (
            <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
              {areaAsk ?? copy.detail}
            </span>
          ) : null}
        </span>
      ) : null}

      {/* Read by the step gate. Present ONLY once the vendor has agreed — a
          geocode that nobody looked at must not be able to pass the step, which
          is exactly how a shop got created at an unverified address. */}
      {confirmed ? <input type="hidden" name="location_confirmed" value="yes" /> : null}

      {pin ? (
        <>
          <input type="hidden" name="hq_latitude" value={pin.lat} />
          <input type="hidden" name="hq_longitude" value={pin.lng} />
          {/* Posted only alongside a real pin: a country with no coordinates
              would be a claim about a place nobody marked. */}
          {country ? <input type="hidden" name="hq_country" value={country} /> : null}
          {located && region ? <input type="hidden" name="hq_region" value={region} /> : null}
        </>
      ) : null}

      {/* 📍 `located`: what the door posts. The city only once confirmed (or kept as typed when the lookup FAILED); the
          address only for an address or a pin — never the words of an area ("quezon" is not an address). */}
      {located && postedCity ? <input type="hidden" id="open-shop-location_city" name="location_city" autoComplete="address-level2" value={postedCity} /> : null}
      {located && confirmed && !areaAsk && address.trim() ? <input type="hidden" name="hq_address" value={address.trim()} /> : null}

      {/* Asked only while the City box is EMPTY — "type your city above" beside a city already there reads as wrong. */}
      {!detecting && missed && !city.trim() ? (
        <span className="block text-xs" style={{ color: 'var(--m-slate)' }} aria-live="polite">
          Couldn&rsquo;t name that spot — type your city above.
        </span>
      ) : null}

      {error ? (
        <span
          id="open-shop-err-location"
          className="flex items-start gap-1.5 text-xs"
          style={{ color: 'var(--m-mulberry-deep)' }}
          role="alert"
          data-open-shop-field-error="location"
        >
          <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </span>
      ) : null}
    </div>
  );
}
