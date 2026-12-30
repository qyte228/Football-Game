let audio: AudioContext, gain: GainNode;
export function init(volume: number) {
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.connect(audio.destination);
  }
  audio.resume();
  gain.gain.value = volume / 100;
}
export function sound(kind: string) {
  if (!audio) return;
  const t = audio.currentTime,
    post = kind === "post",
    whistle = kind === "whistle",
    goal = kind === "goal",
    length = goal ? 2.6 : post ? 0.72 : whistle ? 0.32 : 0.16;
  const env = audio.createGain();
  env.connect(gain);
  env.gain.setValueAtTime(goal ? 0.24 : whistle ? 0.085 : 0.26, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  if (goal) {
    const buf = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate),
      a = buf.getChannelData(0);
    for (let i = 1; i < a.length; i++)
      a[i] = a[i - 1] * 0.84 + Math.random() - 0.5;
    const n = audio.createBufferSource();
    n.buffer = buf;
    n.connect(env);
    n.start();
  } else {
    const osc = audio.createOscillator();
    osc.frequency.setValueAtTime(
      post ? 840 : whistle ? 2430 : kind === "kick" ? 186 : 98,
      t,
    );
    osc.frequency.exponentialRampToValueAtTime(
      post ? 790 : whistle ? 2930 : 31,
      t + length,
    );
    osc.connect(env);
    osc.start();
    osc.stop(t + length);
  }
}
