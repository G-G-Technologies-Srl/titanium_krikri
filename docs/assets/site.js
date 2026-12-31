const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Theme
$("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = getComputedStyle(root).colorScheme === "dark"
    || (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch { /* the choice lasts for this page */ }
});

// The icon winks every five seconds while it is in view, and under the pointer.
{
  const icon = $("icon"), eye = icon.querySelector("g circle");
  const closed = { scale: "1.3 0.24", easing: "ease-out" };
  const wink = () => {
    if (still.matches || eye.getAnimations().length) return;
    eye.animate([{ scale: "1 1", easing: "ease-in" }, { ...closed, offset: 0.3 }, { ...closed, offset: 0.6 }, { scale: "1 1" }], 480);
  };
  icon.addEventListener("pointerenter", wink);
  let first, loop;
  new IntersectionObserver(([entry]) => {
    clearTimeout(first);
    clearInterval(loop);
    if (!entry.isIntersecting) return;
    first = setTimeout(() => {
      wink();
      loop = setInterval(wink, 5000);
    }, 1200);
  }, { threshold: 0.9 }).observe(icon);
}

// The map: a message goes straight to Marco, or waits in the home node until he is back.
{
  const map = $("map"), dot = $("dot"), send = $("send"), power = $("power");
  let on = true, waiting = false;

  const say = (key) => { $("mapText").textContent = map.dataset[key]; };
  const place = ({ x, y }) => { dot.setAttribute("cx", x); dot.setAttribute("cy", y); };

  function travel(id) {
    const path = $(id), length = path.getTotalLength(), time = still.matches ? 0 : 900;
    dot.classList.add("on");
    return new Promise((done) => {
      const start = performance.now();
      const step = (now) => {
        const t = time ? Math.min(Math.max((now - start) / time, 0), 1) : 1;
        place(path.getPointAtLength(length * (1 - (1 - t) ** 2)));
        if (t < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }

  async function run(action) {
    send.disabled = power.disabled = true;
    await action();
    send.disabled = waiting;
    power.disabled = false;
  }

  send.addEventListener("click", () => run(async () => {
    await travel(on ? "direct" : "toHome");
    waiting = !on;
    say(on ? "direct" : "waiting");
  }));

  power.addEventListener("click", () => run(async () => {
    on = !on;
    map.classList.toggle("off", !on);
    power.textContent = on ? map.dataset.off : map.dataset.on;
    if (on && waiting) {
      await travel("fromHome");
      waiting = false;
      say("delivered");
    } else {
      dot.classList.remove("on");
      say(on ? "idle" : "idleOff");
    }
  }));
}

// The signal: one chirp, and two in reply. The first time it comes into view it is played without sound.
{
  let audio;

  // "Cri": the snap of the metal, then a trill that rises like the call of a cricket.
  function chirp(at) {
    const tone = audio.createOscillator(), bright = audio.createOscillator(), soft = audio.createGain(), gain = audio.createGain();
    for (const [voice, ratio] of [[tone, 1], [bright, 2]]) {
      voice.frequency.setValueAtTime(3300 * ratio, at);
      voice.frequency.exponentialRampToValueAtTime(4300 * ratio, at + 0.14);
      voice.start(at);
      voice.stop(at + 0.17);
    }
    soft.gain.value = 0.25;
    gain.gain.setValueAtTime(0, at);
    for (let pulse = 0; pulse < 6; pulse++) {
      const start = at + pulse * 0.025;
      gain.gain.linearRampToValueAtTime(pulse ? 0.3 : 0.45, start + 0.003);
      gain.gain.linearRampToValueAtTime(0.02, start + 0.021);
    }
    gain.gain.linearRampToValueAtTime(0, at + 0.16);
    tone.connect(gain);
    bright.connect(soft).connect(gain);
    gain.connect(audio.destination);
  }

  const marks = $("signal").children, words = $("code").children;
  const flash = (n) => {
    if (still.matches) return;
    for (const part of [marks[n], words[n]]) part.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: 300, easing: "ease-out" });
  };
  async function signal() {
    flash(0);
    await wait(750);
    flash(1);
    await wait(250);
    flash(1);
    await wait(300);
  }

  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    setTimeout(signal, 400);
  }, { threshold: 0.8 }).observe($("signal"));

  $("play").addEventListener("click", async ({ currentTarget: button }) => {
    button.disabled = true;
    try {
      // On an iPhone in silent mode the button would seem broken: who presses it wants to hear.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
      audio ??= new AudioContext();
      await audio.resume();
      for (const at of [0, 0.75, 1]) chirp(audio.currentTime + 0.05 + at);
      await signal();
    } finally {
      button.disabled = false;
    }
  });
}
