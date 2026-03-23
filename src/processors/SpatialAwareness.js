// ─── Spatial Awareness ───────────────────────────────────────────────
// Device-to-device spatial detection via:
// 1. Ultrasonic ranging (speaker/mic chirp timing)
// 2. Vibration correlation (shared-surface accelerometer patterns)
// 3. Magnetic field correlation (same-room field distortions)

import { crossCorrelation } from '../math/dsp.js';
import { mean, variance } from '../math/statistics.js';
import { KalmanFilter1D } from '../math/kalman.js';
import { SIGNAL_EVENTS } from '../events/signals.js';

const SPEED_OF_SOUND = 343; // m/s at 20°C

export class SpatialAwareness {
  constructor(opts = {}) {
    this.name = 'spatial';
    this.eventName = SIGNAL_EVENTS.SPATIAL_PEER;

    this._peers = new Map(); // peerId → PeerState
    this._channels = new Map(); // peerId → communication channel
  }

  update(fusedState, dt) {
    // Spatial awareness needs peer data — process any pending peer messages
    for (const [peerId, peer] of this._peers) {
      this._updatePeer(peerId, peer, fusedState, dt);
    }

    return this.getSignal(fusedState.timestamp);
  }

  /**
   * Register a peer device for spatial tracking.
   * @param {string} peerId
   * @param {object} channel - Must have send(data) and onMessage(cb) methods
   */
  addPeer(peerId, channel) {
    const peer = {
      id: peerId,
      channel,
      distance: null,
      confidence: 0,
      method: null,
      lastUpdate: 0,
      distanceFilter: new KalmanFilter1D({ R: 0.5, Q: 0.1, x0: 0, P0: 100 }),
      remoteAccelBuffer: [],
      remoteMagBuffer: [],
    };

    this._peers.set(peerId, peer);

    // Listen for peer messages
    if (channel && channel.onMessage) {
      channel.onMessage((msg) => this._handlePeerMessage(peerId, msg));
    }

    return peer;
  }

  removePeer(peerId) {
    this._peers.delete(peerId);
  }

  /**
   * Estimate distance from ultrasonic chirp round-trip time.
   * @param {number} sendTime - When chirp was sent (ms)
   * @param {number} receiveTime - When chirp was detected (ms)
   * @returns {number} Distance in meters
   */
  ultrasonicDistance(sendTime, receiveTime) {
    const roundTripMs = receiveTime - sendTime;
    const oneWayMs = roundTripMs / 2;
    return (oneWayMs / 1000) * SPEED_OF_SOUND;
  }

  /**
   * Detect co-location via accelerometer cross-correlation.
   * Two devices on the same surface share vibration patterns.
   * @param {number[]} localAccel - Local accelerometer magnitude buffer
   * @param {number[]} remoteAccel - Remote accelerometer magnitude buffer
   * @returns {{ colocated: boolean, correlation: number }}
   */
  vibrationCorrelation(localAccel, remoteAccel) {
    if (localAccel.length < 30 || remoteAccel.length < 30) {
      return { colocated: false, correlation: 0 };
    }

    const maxLag = Math.min(10, Math.floor(localAccel.length / 4));
    const { correlation } = crossCorrelation(localAccel, remoteAccel, maxLag);

    return {
      colocated: correlation > 0.5,
      correlation,
    };
  }

  /**
   * Detect same-room via magnetic field correlation.
   * Nearby devices see similar building-induced field distortions.
   * @param {number[]} localMag - Local magnetometer magnitude buffer
   * @param {number[]} remoteMag - Remote magnetometer magnitude buffer
   * @returns {{ sameRoom: boolean, correlation: number }}
   */
  magneticCorrelation(localMag, remoteMag) {
    if (localMag.length < 10 || remoteMag.length < 10) {
      return { sameRoom: false, correlation: 0 };
    }

    const minLen = Math.min(localMag.length, remoteMag.length);
    const a = localMag.slice(-minLen);
    const b = remoteMag.slice(-minLen);
    const maxLag = Math.min(5, Math.floor(minLen / 4));
    const { correlation } = crossCorrelation(a, b, maxLag);

    return {
      sameRoom: correlation > 0.6,
      correlation,
    };
  }

  _handlePeerMessage(peerId, msg) {
    const peer = this._peers.get(peerId);
    if (!peer) return;

    if (msg.type === 'accel') {
      peer.remoteAccelBuffer = msg.data;
    } else if (msg.type === 'mag') {
      peer.remoteMagBuffer = msg.data;
    } else if (msg.type === 'chirp_response') {
      const distance = this.ultrasonicDistance(msg.sendTime, msg.receiveTime);
      peer.distanceFilter.filter(distance);
      peer.distance = peer.distanceFilter.getState();
      peer.method = 'ultrasonic';
      peer.confidence = Math.min(1, 0.7 + 0.3 * (1 / (1 + distance)));
      peer.lastUpdate = Date.now();
    }
  }

  _updatePeer(peerId, peer, fusedState, dt) {
    // Try vibration correlation if we have local + remote accel data
    const localAccel = (fusedState.buffers.accelerometer || []).map(s =>
      Math.sqrt((s.x||0)**2 + (s.y||0)**2 + (s.z||0)**2)
    );

    if (localAccel.length >= 30 && peer.remoteAccelBuffer.length >= 30) {
      const vib = this.vibrationCorrelation(localAccel, peer.remoteAccelBuffer);
      if (vib.colocated && (peer.method !== 'ultrasonic' || peer.confidence < 0.5)) {
        peer.method = 'vibration';
        peer.confidence = Math.min(1, vib.correlation);
        peer.distance = vib.correlation > 0.7 ? 0.5 : 2; // rough estimate
        peer.lastUpdate = Date.now();
      }
    }

    // Try magnetic correlation
    const localMag = (fusedState.buffers.magnetometer || []).map(s =>
      Math.sqrt((s.x||0)**2 + (s.y||0)**2 + (s.z||0)**2)
    );

    if (localMag.length >= 10 && peer.remoteMagBuffer.length >= 10) {
      const mag = this.magneticCorrelation(localMag, peer.remoteMagBuffer);
      if (mag.sameRoom && !peer.method) {
        peer.method = 'magnetic';
        peer.confidence = Math.min(1, mag.correlation * 0.8);
        peer.distance = null; // magnetic only tells same-room, not distance
        peer.lastUpdate = Date.now();
      }
    }
  }

  getSignal(timestamp) {
    const peers = [];
    for (const [peerId, peer] of this._peers) {
      peers.push({
        peerId,
        distance: peer.distance,
        confidence: peer.confidence,
        method: peer.method,
      });
    }
    return {
      peers,
      confidence: peers.length > 0 ? Math.max(...peers.map(p => p.confidence)) : 0,
      timestamp: timestamp || 0,
    };
  }

  reset() {
    this._peers.clear();
    this._channels.clear();
  }
}
