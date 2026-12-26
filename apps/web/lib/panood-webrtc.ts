/**
 * Browser-only WebRTC transport for the REAL Live Studio multicam controller —
 * a direct generalization of the proven homepage-demo transport
 * (lib/demo-webrtc.ts, DECISION_LOG 2026-07-03). Same protocol, same STUN-only
 * ICE, same ephemeral Supabase Realtime signaling — but keyed on the EVENT
 * (`panood-rtc:{eventId}`) with an arbitrary string `slot` per camera (the
 * control room uses the same `cam{index}` key as a program source, so a slot
 * maps 1:1 to what's on air). So it carries any number of cameras instead of the
 * demo's fixed two.
 *
 * Topology: each operator phone is a PUBLISHER (getUserMedia → RTCPeerConnection);
 * the couple's control room is the VIEWER (one peer connection per live camera
 * slot). Media flows peer-to-peer and NEVER touches Supabase or any Setnayan
 * server — nothing is recorded, nothing is stored (owner-locked light-privacy).
 * ICE: public STUN always, plus an optional short-lived Cloudflare TURN relay
 * passed in by the caller (from `getPanoodIceServers`, minted server-side). STUN
 * alone can't traverse symmetric NAT / CGNAT — the norm for operator phones on
 * their own mobile data at a venue — so a TURN relay is what lets those cameras
 * reach the control room at all. If no `iceServers` is passed (or TURN isn't
 * configured) this falls back to STUN-only, and a still-unreachable camera fails
 * cleanly after the timeout. (Same pattern the homepage demo proved — lib/demo-webrtc.ts.)
 *
 * Gated by NEXT_PUBLIC_PANOOD_STREAMING_ENABLED (panoodStreamingEnabled) — the
 * callers only invoke this once the owner has flipped real streaming on for a
 * real-event test.
 *
 * Protocol (phone offers, viewer answers — the side with media initiates):
 *   cam-hello    {slot}                    phone announces itself, retries until acked
 *   viewer-hello {}                         viewer announces on subscribe + acks cam-hello
 *   rtc-offer    {slot, sdp, page}          phone → viewer
 *   rtc-answer   {slot, sdp}                viewer → phone
 *   rtc-ice      {slot, side, candidate}    trickle ICE, both directions
 *   cam-bye      {slot, key}               the phone left on purpose: nobody asks it back. `key` proves it is the page
 *                                          its offer named (`goodbyeIsFrom`): no other phone, and no earlier page of
 *                                          the same phone, can end it
 *   cam-held     {slot}                    a viewer has this camera now: the others stop asking for it
 *   runner-*     {id, …}                   which of several open control rooms runs the show (lib/panood-one-runner.ts);
 *                                          only that one answers a phone. On a channel of the control rooms' own
 * A viewer that HAD a camera and lost its connection says `viewer-hello {slot}` again until it is back
 * (lib/panood-camera-returns.ts). A phone answers a hello without a slot, or with its own.
 */

import { createClient } from '@/lib/supabase/client';
import { cameraReturns, goodbyeIsFrom, pageLeavesOnPurpose, pageNameFor } from '@/lib/panood-camera-returns';
import { NOBODY_ANSWERS_MS, oneRunner, type RunnerRole, type SendsBy } from '@/lib/panood-one-runner';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type PeerConnectionState =
  | 'waiting' // signaling up, no peer yet
  | 'connecting'
  | 'connected'
  | 'failed';

/** STUN-only fallback when a caller passes no `iceServers` (or TURN is unconfigured). */
const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

/** Past this, a peer stuck mid-handshake is declared failed (STUN-only has no TURN fallback to keep waiting for). */
import { isSignalFailureStatus, SIGNAL_REFUSED_NOTICE } from '@/lib/panood-signal-status';

export { isSignalFailureStatus, SIGNAL_REFUSED_NOTICE };

const CONNECT_TIMEOUT_MS = 15_000;
const HELLO_RETRY_MS = 2_000;

/**
 * ⭐ THE JWT THE PRIVATE CHANNEL IS JUDGED ON — and why it must be set explicitly.
 *
 * `signalChannelConfig()` sets `private: true`, so Supabase evaluates RLS on
 * `realtime.messages` for every subscribe. That predicate is
 * `public.panood_rtc_can_access(topic)`, and its FIRST line is:
 *
 *     IF auth.uid() IS NULL THEN RETURN FALSE; END IF;
 *
 * `auth.uid()` there resolves from the token held by the REALTIME SOCKET, which is
 * a different thing from the session the REST client uses. Until the socket is told
 * the user's access token it carries the anon key, `auth.uid()` is NULL, and every
 * subscribe on this topic is refused — for the camera AND the control room alike,
 * on the same machine, with no network in between.
 *
 * 🔑 THAT IS INVISIBLE WITHOUT THE STATUS HANDLING BELOW: a refused subscribe and a
 * slow one both leave the page reading "connecting to the controller…" forever.
 * Measured 2026-09-01 — an hour of a wedding platform's only live transport spent
 * guessing, because the one signal that answers it was being discarded.
 *
 * Re-primed on every call rather than once at client construction: a token refresh
 * mid-ceremony must not silently downgrade the socket to anon on the next reconnect.
 */
async function primeRealtimeAuth(supabase: ReturnType<typeof createClient>): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) supabase.realtime.setAuth(token);
  } catch {
    // Deliberately swallowed: subscribe still runs, and its status is now REPORTED
    // rather than dropped, so the refusal shows up as a refusal.
  }
}

function signalChannelName(eventId: string): string {
  return `panood-rtc:${eventId}`;
}

/** Where the control rooms settle who runs the show (`runner-*`). The hosts and their team join it; a camera phone does
 *  not (migration `the_control_rooms_have_a_channel`). */
function screensChannelName(eventId: string): string {
  return `panood-rtc:${eventId}:screens`;
}

/**
 * Channel options for the signaling topic.
 *
 * `private: true` is a SECURITY REQUIREMENT, not a preference. Supabase evaluates RLS on
 * `realtime.messages` for PRIVATE channels only — a public channel is unauthenticated by
 * definition, and this one is keyed on an event id that travels in dashboard URLs and QR links.
 *
 * Without it, the policies in migration 20270829134804 are dead code and ANY stranger holding an
 * event id could answer a camera's offer. The transport is one-publisher → one-viewer per slot,
 * so that hijack does not merely eavesdrop — it TAKES the camera, and the couple's own control
 * room goes black on that tile, mid-ceremony.
 *
 * Both halves must ship together. Do not flip this back to public.
 */
function signalChannelConfig() {
  return {
    config: {
      private: true as const,
      broadcast: { self: false },
    },
  };
}

/**
 * The last word of a page that is going away. A message on the live channel is dropped with the page (seen in the lab:
 * two of three closed tabs, every page left for another), so this one goes as a request the browser finishes by itself.
 */
function sayLast(
  supabase: ReturnType<typeof createClient>,
  channel: RealtimeChannel,
  topic: string,
  event: string,
  payload: Record<string, unknown>,
): void {
  try {
    void fetch(channel.broadcastEndpointURL, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: supabase.realtime.apiKey ?? '',
        Authorization: `Bearer ${supabase.realtime.accessTokenValue ?? ''}`,
      },
      body: JSON.stringify({ messages: [{ topic, event, payload, private: true }] }),
    }).catch(() => {});
  } catch {
    // Not said: the screen goes on asking for a while, which harms nothing.
  }
}

/** A screen that asked this short a time before the other one hung up is the one that takes over. */
const ASKED_JUST_NOW_MS = 3_000;

type Sdp = { type: RTCSdpType; sdp: string };

/** A camera slot is any non-empty string (the control room uses `cam{index}`). */
function isSlot(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function watchConnectionState(
  pc: RTCPeerConnection,
  onState: (state: PeerConnectionState) => void,
): () => void {
  let settled = false;
  const timeout = setTimeout(() => {
    if (!settled) onState('failed');
  }, CONNECT_TIMEOUT_MS);
  const handler = () => {
    if (pc.connectionState === 'connected') {
      settled = true;
      clearTimeout(timeout);
      onState('connected');
    } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      settled = true;
      clearTimeout(timeout);
      onState('failed');
    } else if (pc.connectionState === 'connecting') {
      onState('connecting');
    }
  };
  pc.addEventListener('connectionstatechange', handler);
  return () => {
    clearTimeout(timeout);
    pc.removeEventListener('connectionstatechange', handler);
  };
}

export type CameraPublisher = { close: () => void };

/**
 * Phone side: publish a local MediaStream as camera `slot` on this event.
 * Announces itself until the viewer acks, then offers; re-offers if the viewer
 * says hello again while this peer isn't connected (e.g. the answer got lost).
 */
export function publishPanoodCamera({
  eventId,
  slot,
  stream,
  onState,
  onSignalRefused,
  iceServers = DEFAULT_ICE_SERVERS,
}: {
  eventId: string;
  slot: string;
  stream: MediaStream;
  onState: (state: PeerConnectionState) => void;
  /**
   * The signalling channel refused outright (see isSignalFailureStatus). Distinct
   * from `onState('failed')`, which also covers a peer that never connected: this
   * one means the two ends never got to talk at all, and it is not the host's fault.
   */
  onSignalRefused?: (status: string) => void;
  /** STUN + (ideally) a minted TURN relay from `getPanoodIceServers`; STUN-only if omitted. */
  iceServers?: RTCIceServer[];
}): CameraPublisher {
  const supabase = createClient();
  let pc: RTCPeerConnection | null = null;
  let unwatch: (() => void) | null = null;
  let helloTimer: ReturnType<typeof setInterval> | null = null;
  const key = crypto.randomUUID();
  const pageName = pageNameFor(key);
  let closed = false;

  const channel: RealtimeChannel = supabase.channel(
    signalChannelName(eventId),
    signalChannelConfig(),
  );

  const send = (event: string, payload: Record<string, unknown>) => {
    void channel.send({ type: 'broadcast', event, payload });
  };

  const stopHello = () => {
    if (helloTimer) {
      clearInterval(helloTimer);
      helloTimer = null;
    }
  };

  const announce = () => {
    stopHello();
    send('cam-hello', { slot });
    helloTimer = setInterval(() => {
      if (pc && pc.connectionState === 'connected') stopHello();
      else send('cam-hello', { slot });
    }, HELLO_RETRY_MS);
  };

  // "Run it here" on another screen: the old one hangs up and the new one asks, in either order. The connection still says
  // "connected" for some seconds after that; its transport says "closed" at once.
  let hungUp = false;
  let askedInVainAt = 0;
  let offers = Date.now(); // asked twice in a row, it offers twice: an answer names the offer it is for, on this page
  const startOffer = async () => {
    if (closed) return;
    if (pc && pc.connectionState === 'connected' && !hungUp) {
      askedInVainAt = Date.now();
      return;
    }
    hungUp = false;
    const offerNo = ++offers;
    stopHello();
    pc?.close();
    unwatch?.();
    pc = new RTCPeerConnection({ iceServers });
    unwatch = watchConnectionState(pc, onState);
    for (const track of stream.getTracks()) pc.addTrack(track, stream);
    pc.onicecandidate = (e) => {
      if (e.candidate) send('rtc-ice', { slot, side: 'cam', candidate: e.candidate.toJSON() });
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const mine = pc;
    const transport = mine.getSenders()[0]?.transport;
    transport?.addEventListener('statechange', () => {
      if (closed || pc !== mine || transport.state !== 'closed') return;
      hungUp = true;
      if (Date.now() - askedInVainAt < ASKED_JUST_NOW_MS) void startOffer();
    });
    send('rtc-offer', { slot, page: await pageName, offerNo, sdp: { type: offer.type, sdp: offer.sdp } });
    onState('connecting');
  };

  channel
    .on('broadcast', { event: 'viewer-hello' }, ({ payload }) => {
      const asked = (payload as { slot?: unknown } | undefined)?.slot;
      if (isSlot(asked) && asked !== slot) return; // another camera is asked back
      void startOffer();
    })
    .on('broadcast', { event: 'rtc-answer' }, ({ payload }) => {
      const p = payload as { slot?: string; sdp?: Sdp; offerNo?: unknown };
      if (p.slot !== slot || !p.sdp || !pc) return;
      if (p.offerNo !== undefined && p.offerNo !== offers) return;
      void pc.setRemoteDescription(new RTCSessionDescription(p.sdp)).catch(() => onState('failed'));
    })
    .on('broadcast', { event: 'rtc-ice' }, ({ payload }) => {
      const p = payload as { slot?: string; side?: string; candidate?: RTCIceCandidateInit };
      if (p.slot !== slot || p.side !== 'viewer' || !p.candidate || !pc) return;
      void pc.addIceCandidate(p.candidate).catch(() => {});
    })
    ;

  // Prime the socket's JWT BEFORE subscribing — a private channel is judged on it.
  void primeRealtimeAuth(supabase).then(() => {
    if (closed) return;
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED' && !closed) {
        // Announce until the viewer acks with viewer-hello (which triggers the
        // offer) — covers either side subscribing first.
        announce();
        return;
      }
      // ⭐ THE BRANCH THAT DID NOT EXIST. Silence here is what made a refused
      // channel look identical to a slow one for as long as anyone cared to wait.
      if (isSignalFailureStatus(status) && !closed) {
        console.error(`[panood-rtc] publisher subscribe ${status} on ${signalChannelName(eventId)}`);
        stopHello();
        onSignalRefused?.(status);
        onState('failed');
      }
    });
  });

  // Leaving on purpose is said, so no screen keeps asking for a camera that went home. A locked phone, one in the
  // background and a lost network say nothing, and are asked back.
  const sayGoodbye = () => {
    if (!closed && channel.state === 'joined') send('cam-bye', { slot, key });
  };
  // Some phones fire `pagehide` when they lock. It counts as leaving only when the page was in front and is not kept
  // (`pageLeavesOnPurpose`); and a page that is back after all announces itself again.
  let saidGoodbye = false;
  const onPageHide = (e: PageTransitionEvent) => {
    if (!pageLeavesOnPurpose({ kept: e.persisted, inFront: document.visibilityState === 'visible' })) return;
    if (!closed) sayLast(supabase, channel, signalChannelName(eventId), 'cam-bye', { slot, key });
    saidGoodbye = true;
  };
  const onPageBack = () => {
    if (!saidGoodbye || closed || document.visibilityState !== 'visible') return;
    saidGoodbye = false;
    unwatch?.();
    pc?.close(); // the screen let go of it at the goodbye
    pc = null;
    announce();
  };
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageBack);
  document.addEventListener('visibilitychange', onPageBack);

  return {
    close: () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageBack);
      document.removeEventListener('visibilitychange', onPageBack);
      sayGoodbye();
      closed = true;
      stopHello();
      unwatch?.();
      pc?.close();
      pc = null;
      void supabase.removeChannel(channel);
    },
  };
}

export type ControlRoomViewer = {
  close: () => void;
  /** The cameras the event has now. One that is no longer among them is not asked back. */
  listCameras: (slots: readonly string[]) => void;
  /** Run the show on this screen; the one that ran it stands by. */
  runHere: () => void;
  /** `sends` answers differently now. */
  sendsChanged: () => void;
};

/**
 * Desktop/control-room side: receive every publishing camera on this event.
 * Fires `onTrack(slot, stream)` when a camera's media arrives and
 * `onSlotState(slot, state)` as each peer's connection progresses/fails. Slots
 * are discovered dynamically (any camera that says hello), so it scales past the
 * demo's fixed two.
 */
export function watchPanoodCameras({
  eventId,
  onTrack,
  onSlotState,
  onComingBack,
  onRole,
  sends,
  onOther,
  onSignalRefused,
  iceServers = DEFAULT_ICE_SERVERS,
}: {
  eventId: string;
  onTrack: (slot: string, stream: MediaStream) => void;
  onSlotState: (slot: string, state: PeerConnectionState) => void;
  /** A camera this screen had lost its connection and is being asked back (true), or that is over (false). */
  onComingBack?: (slot: string, comingBack: boolean) => void;
  /** Whether this screen runs the show, stands by for another one, or still asks. Standing by, it has no camera. */
  onRole?: (role: RunnerRole) => void;
  /** Does this screen send the show to the viewers, or would it if it ran the show? */
  sends?: () => SendsBy;
  /** Standing by: how the screen that runs the show sends it to the viewers, if it does. */
  onOther?: (sends: SendsBy) => void;
  /** The signalling channel refused outright — no camera can reach this viewer. */
  onSignalRefused?: (status: string) => void;
  /** STUN + (ideally) a minted TURN relay from `getPanoodIceServers`; STUN-only if omitted. */
  iceServers?: RTCIceServer[];
}): ControlRoomViewer {
  const supabase = createClient();
  const pcs = new Map<string, RTCPeerConnection>();
  const unwatchers = new Map<string, () => void>();
  const startedAt = new Map<string, number>();
  const pages = new Map<string, unknown>(); // which phone page each camera's connection belongs to
  const returns = cameraReturns();
  let askTimer: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const channel: RealtimeChannel = supabase.channel(
    signalChannelName(eventId),
    signalChannelConfig(),
  );

  const send = (event: string, payload: Record<string, unknown>) => {
    void channel.send({ type: 'broadcast', event, payload });
  };

  const stopAsking = () => {
    if (askTimer) clearInterval(askTimer);
    askTimer = null;
  };

  const askBack = () => {
    if (!returns.asking()) return stopAsking();
    if (channel.state !== 'joined') return; // this screen is offline itself; it asks once it is back
    const settingUp = (slot: string) => {
      const state = pcs.get(slot)?.connectionState;
      return state === 'new' || state === 'connecting' ? (startedAt.get(slot) ?? null) : null;
    };
    for (const slot of returns.due(settingUp)) send('viewer-hello', { slot });
  };

  const screens: RealtimeChannel = supabase.channel(screensChannelName(eventId), signalChannelConfig());
  let screensOpened = false;
  let aloneTimer: ReturnType<typeof setTimeout> | null = null;

  let listed: readonly string[] = [];
  let toCall = false; // it runs the show, and has not called the cameras since
  const callCameras = () => {
    if (!toCall || closed || channel.state !== 'joined') return;
    toCall = false;
    send('viewer-hello', {});
    returns.expect(listed);
    askTimer ??= setInterval(askBack, 1_000);
  };
  const runner = oneRunner({
    id: crypto.randomUUID(),
    send: (event, payload) => {
      if (screens.state === 'joined') void screens.send({ type: 'broadcast', event, payload });
    },
    hasPictures: () => [...pcs.values()].some((pc) => pc.connectionState === 'connected'),
    sends,
    onOther,
    onRole: (role) => {
      if (closed) return;
      if (role === 'runs') {
        toCall = true;
        callCameras();
      } else if (role === 'stands-by') {
        toCall = false;
        stopAsking();
        returns.forget();
        for (const off of unwatchers.values()) off();
        unwatchers.clear();
        for (const pc of pcs.values()) pc.close();
        pcs.clear();
      }
      onRole?.(role);
    },
  });
  const runs = () => runner.role() === 'runs';
  const runnerTimer = setInterval(runner.tick, 1_000);
  const onPageHide = (e: PageTransitionEvent) => {
    if (!pageLeavesOnPurpose({ kept: e.persisted, inFront: document.visibilityState === 'visible' })) return;
    runner.leave((event, payload) => sayLast(supabase, screens, screensChannelName(eventId), event, payload));
    // Hang up, so the phones answer the next screen at once instead of waiting for this one.
    for (const pc of pcs.values()) pc.close();
    setTimeout(() => {
      if (closed) return; // …and a page that is here after all asks for its cameras back
      for (const slot of pcs.keys()) if (returns.lost(slot)) onComingBack?.(slot, true);
      if (returns.asking()) askTimer ??= setInterval(askBack, 1_000);
    }, 3_000);
  };
  window.addEventListener('pagehide', onPageHide);

  /** Close this camera's connection and forget it: it left, or another screen has it. */
  const letGo = (slot: string) => {
    returns.letGo(slot);
    unwatchers.get(slot)?.();
    unwatchers.delete(slot);
    pcs.get(slot)?.close();
    pcs.delete(slot);
    onComingBack?.(slot, false);
    onSlotState(slot, 'failed');
  };

  /** Follow one connection for as long as it is this camera's own: held, shaky, or over. */
  const followConnection = (slot: string, pc: RTCPeerConnection) => {
    pc.addEventListener('connectionstatechange', () => {
      if (closed || pcs.get(slot) !== pc) return;
      if (pc.connectionState === 'connected') {
        returns.connected(slot);
        send('cam-held', { slot });
        onComingBack?.(slot, false);
      } else if (pc.connectionState === 'disconnected') {
        if (returns.had(slot)) onComingBack?.(slot, true); // it may still recover by itself: told, not yet asked
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (!returns.lost(slot)) return;
        onComingBack?.(slot, true);
        askBack();
        askTimer ??= setInterval(askBack, 1_000);
      }
    });
  };

  const answerOffer = async (slot: string, sdp: Sdp, offerNo: unknown) => {
    if (closed || !runs() || !returns.mayAnswer(slot)) return;
    // A fresh offer for a slot replaces any previous peer (phone retried).
    pcs.get(slot)?.close();
    unwatchers.get(slot)?.();
    const pc = new RTCPeerConnection({ iceServers });
    pcs.set(slot, pc);
    startedAt.set(slot, Date.now());
    followConnection(slot, pc);
    unwatchers.set(slot, watchConnectionState(pc, (state) => onSlotState(slot, state)));
    pc.onicecandidate = (e) => {
      if (e.candidate) send('rtc-ice', { slot, side: 'viewer', candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      onTrack(slot, stream);
    };
    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    if (pcs.get(slot) !== pc) return; // a newer offer came meanwhile
    send('rtc-answer', { slot, offerNo, sdp: { type: answer.type, sdp: answer.sdp } });
  };

  channel
    .on('broadcast', { event: 'cam-hello' }, ({ payload }) => {
      const p = payload as { slot?: unknown };
      if (!isSlot(p.slot) || !runs() || !returns.mayAnswer(p.slot)) return;
      // A phone says hello only while it has no connection. If this screen had it, what stands here is a leftover
      // (the page was reloaded, the connection just broke): ask it back at once, by name.
      if (returns.had(p.slot)) {
        onComingBack?.(p.slot, true);
        send('viewer-hello', { slot: p.slot });
        return;
      }
      // Ack so the phone stops hello-ing and sends (or re-sends) its offer — but
      // only nudge a slot that isn't already connected. Surfacing 'connecting'
      // here (before any offer lands) lets the control room flip that camera tile
      // from "waiting for a scan" the moment a phone joins.
      if (pcs.get(p.slot)?.connectionState !== 'connected') {
        onSlotState(p.slot, 'connecting');
        send('viewer-hello', {});
      }
    })
    .on('broadcast', { event: 'cam-bye' }, ({ payload }) => {
      const p = payload as { slot?: unknown; key?: unknown };
      if (!isSlot(p.slot)) return;
      const slot = p.slot;
      const page = pages.get(slot);
      void goodbyeIsFrom(page, p.key).then((itIs) => {
        if (itIs && !closed && pages.get(slot) === page) letGo(slot);
      });
    })
    .on('broadcast', { event: 'cam-held' }, ({ payload }) => {
      const p = payload as { slot?: unknown };
      if (isSlot(p.slot) && pcs.has(p.slot)) letGo(p.slot); // a phone sends to one screen: it is there now
    })
    .on('broadcast', { event: 'viewer-hello' }, ({ payload }) => {
      const p = payload as { slot?: unknown } | undefined;
      if (isSlot(p?.slot)) returns.otherAsks(p.slot);
    })
    .on('broadcast', { event: 'rtc-offer' }, ({ payload }) => {
      const p = payload as { slot?: unknown; sdp?: Sdp; page?: unknown; offerNo?: unknown };
      if (!isSlot(p.slot) || !p.sdp) return;
      const slot = p.slot;
      if (returns.mayAnswer(slot)) pages.set(slot, p.page);
      void answerOffer(slot, p.sdp, p.offerNo).catch(() => onSlotState(slot, 'failed'));
    })
    .on('broadcast', { event: 'rtc-ice' }, ({ payload }) => {
      const p = payload as { slot?: unknown; side?: string; candidate?: RTCIceCandidateInit };
      if (!isSlot(p.slot) || p.side !== 'cam' || !p.candidate) return;
      void pcs.get(p.slot)?.addIceCandidate(p.candidate).catch(() => {});
    })
    ;

  screens
    .on('broadcast', { event: 'runner-ask' }, ({ payload }) => runner.heard('runner-ask', payload))
    .on('broadcast', { event: 'runner-here' }, ({ payload }) => runner.heard('runner-here', payload))
    .on('broadcast', { event: 'runner-take' }, ({ payload }) => runner.heard('runner-take', payload))
    .on('broadcast', { event: 'runner-bye' }, ({ payload }) => runner.heard('runner-bye', payload));

  void primeRealtimeAuth(supabase).then(() => {
    if (closed) return;
    screens.subscribe((status) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') {
        screensOpened = true;
        runner.joined();
      } else {
        runner.lost();
        if (!screensOpened) runner.alone();
      }
    });
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED' && !closed) {
        callCameras();
        // The cameras never wait for the screens' channel: not open by now, this screen runs the show, and asks later.
        aloneTimer ??= setTimeout(() => {
          if (!closed && !screensOpened) runner.alone();
        }, NOBODY_ANSWERS_MS);
        return;
      }
      if (isSignalFailureStatus(status) && !closed) {
        console.error(`[panood-rtc] viewer subscribe ${status} on ${signalChannelName(eventId)}`);
        onSignalRefused?.(status);
      }
    });
  });

  return {
    listCameras: (slots) => {
      listed = slots;
      returns.list(slots);
    },
    runHere: runner.take,
    sendsChanged: runner.sendsChanged,
    close: () => {
      runner.leave();
      closed = true;
      clearInterval(runnerTimer);
      if (aloneTimer) clearTimeout(aloneTimer);
      window.removeEventListener('pagehide', onPageHide);
      stopAsking();
      for (const [slot, pc] of pcs) {
        unwatchers.get(slot)?.();
        pc.close();
      }
      pcs.clear();
      unwatchers.clear();
      void supabase.removeChannel(channel);
      void supabase.removeChannel(screens);
    },
  };
}
