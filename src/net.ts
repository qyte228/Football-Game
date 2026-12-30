import Peer, { type DataConnection } from "peerjs";
import type { Match } from "./game";
import { clamp } from "./physics";
const keys = [
  "score",
  "stats",
  "active",
  "clock",
  "half",
  "side",
  "phase",
  "event",
  "notice",
  "restart",
  "series",
  "pens",
  "added",
  "taker",
  "delay",
] as const;
const values = [
  "x",
  "z",
  "u",
  "w",
  "face",
  "energy",
  "kick",
  "windup",
  "foot",
  "slide",
  "dive",
  "jump",
  "out",
] as const;
export function snapshot(m: Match) {
  return {
    state: Object.fromEntries(keys.map((k) => [k, m[k]])),
    b: m.b,
    p: m.players.map((p) => values.map((k) => p[k])),
  };
}
export function apply(m: Match, s: ReturnType<typeof snapshot>) {
  if (!Array.isArray(s.p) || s.p.length !== 22 || !s.b) return;
  for (const k of keys) Object.assign(m, { [k]: s.state[k] });
  m.b = s.b;
  m.players.forEach((p, i) =>
    values.forEach((k, j) => Object.assign(p, { [k]: s.p[i][j] })),
  );
}
export class Link {
  peer?: Peer;
  rtc?: RTCPeerConnection;
  channel?: RTCDataChannel;
  data?: DataConnection;
  receive = (v: any) => {};
  status = (s: string) => {};
  start = () => {};
  host = true;
  connected = false;
  config: RTCConfiguration = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  };
  opened() {
    this.connected = true;
    this.status("Соединение установлено");
    this.start();
  }
  lost() {
    this.connected = false;
    this.status("Связь потеряна");
  }
  send(obj: unknown) {
    if (this.data?.open) this.data.send(obj);
    if (
      this.channel?.readyState === "open" &&
      this.channel.bufferedAmount < 65536
    )
      this.channel.send(JSON.stringify(obj));
  }
  close() {
    this.connected = false;
    this.peer?.destroy();
    this.rtc?.close();
  }
  room(code = "") {
    this.host = !code;
    const id = "strike11-" + (code || crypto.randomUUID().slice(0, 8));
    const peer = (this.peer = code
      ? new Peer({ config: this.config })
      : new Peer(id, { config: this.config }));
    const attach = (c: DataConnection) => {
      if (this.data) {
        c.close();
        return;
      }
      this.data = c;
      c.on("data", (o) => this.receive(o));
      c.on("open", () => this.opened());
      c.on("close", () => this.lost());
      c.on("error", () => this.lost());
    };
    peer.on("open", () => {
      if (code) attach(peer.connect(id, { reliable: true }));
      else this.status(id.slice(9));
    });
    peer.on("connection", attach);
    peer.on("error", (e) => this.status("Ошибка подключения • " + e.type));
  }
  async manual(text: string) {
    if (this.rtc && this.host) {
      await this.rtc.setRemoteDescription(JSON.parse(text));
      return "";
    }
    const pc = (this.rtc = new RTCPeerConnection(this.config));
    this.host = !text;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed")
        this.status("Нет прямого маршрута. Попробуйте другую сеть или TURN.");
    };
    const attach = (ch: RTCDataChannel) => {
      this.channel = ch;
      ch.onmessage = (e) => this.receive(JSON.parse(e.data));
      ch.onopen = () => this.opened();
      ch.onclose = () => this.lost();
    };
    if (this.host) attach(pc.createDataChannel("pitch"));
    else {
      pc.ondatachannel = (e) => attach(e.channel);
      await pc.setRemoteDescription(JSON.parse(text));
    }
    await pc.setLocalDescription(
      this.host ? await pc.createOffer() : await pc.createAnswer(),
    );
    if (pc.iceGatheringState !== "complete")
      await new Promise<void>((done) => {
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") done();
        };
        setTimeout(done, 5000);
      });
    return JSON.stringify(pc.localDescription);
  }
}
export function remote(m: Match, v: any) {
  if (!v || !Number.isFinite(v.x + v.z + v.power)) return;
  const k = m.controls[1];
  k.x = clamp(v.x);
  k.z = clamp(v.z);
  k.run = !!v.run;
  if (
    ["pass", "through", "shoot", "skill", "switch", "slide", "tackle"].includes(
      v.action,
    )
  ) {
    k.action = v.action;
    k.power = clamp(v.power, 0, 1);
    k.swipe = String(v.swipe).slice(0, 5);
  }
}
