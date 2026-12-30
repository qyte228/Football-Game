import { RTCPeerConnection } from "werift";
import { Link, snapshot, remote, apply } from "./src/net.ts";
import { defaults } from "./src/teams.ts";
import { Match } from "./src/game.ts";
import assert from "node:assert/strict";
globalThis.RTCPeerConnection = RTCPeerConnection;
const a = new Link(),
  b = new Link();
for (const p of [a, b]) {
  p.config = {
    iceServers: [],
    iceAdditionalHostAddresses: ["127.0.0.1"],
    iceUseIpv6: false,
  };
  p.status = console.log;
}
const host = new Match(defaults),
  client = new Match(defaults);
host.score[0] = 2;
b.receive = (v) => {
  apply(client, v);
  assert.equal(client.score[0], 2);
  b.send({ action: "pass", power: 0.6, x: 0, z: 1 });
};
a.receive = (v) => {
  remote(host, v);
  assert.equal(host.controls[1].action, "pass");
  console.log("DataChannel state + input passed");
  process.exit(0);
};
setTimeout(() => {
  console.log(a.rtc?.connectionState, b.rtc?.connectionState);
  process.exit(1);
}, 35000);
const offer = await a.manual("");
console.log("offer", offer.includes("a=candidate:"));
const answer = await b.manual(offer);
console.log("answer", answer.includes("a=candidate:"));
await a.manual(answer);
setInterval(() => {
  if (a.connected && b.connected) a.send(snapshot(host));
}, 200);
