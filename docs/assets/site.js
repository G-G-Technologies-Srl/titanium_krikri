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

// The examples: one open at a time. In two columns one is always open; on a phone they start closed.
{
  const examples = $("examples"), entries = [...examples.querySelectorAll(".entry")];
  const columns = matchMedia("(min-width: 761px)");
  const isOpen = (entry) => entry.getAttribute("aria-expanded") === "true";

  function open(chosen) {
    for (const entry of entries) {
      entry.setAttribute("aria-expanded", entry === chosen);
      entry.nextElementSibling.hidden = entry !== chosen;
    }
  }
  const settle = () => { if (columns.matches && !entries.some(isOpen)) open(entries[0]); };

  examples.classList.add("live");
  for (const entry of entries) entry.setAttribute("aria-controls", entry.nextElementSibling.id);
  examples.addEventListener("click", (event) => {
    const entry = event.target.closest(".entry");
    if (!entry || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const top = entry.getBoundingClientRect().top;
    open(isOpen(entry) && !columns.matches ? null : entry);
    history.replaceState(null, "", isOpen(entry) ? entry.hash : location.pathname + location.search);
    // The row stays under the finger when another one closes above it.
    scrollBy({ top: entry.getBoundingClientRect().top - top, behavior: "instant" });
  });

  const arrive = () => {
    const entry = entries.find((entry) => entry.hash === location.hash);
    if (!entry) return;
    open(entry);
    entry.nextElementSibling.scrollIntoView({ behavior: "instant" });
  };
  open(null);
  settle();
  arrive();
  addEventListener("hashchange", arrive);
  columns.addEventListener("change", settle);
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
  let audio, rasp, night;

  function noise(fade) {
    const buffer = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-fade * i / data.length);
    return buffer;
  }

  // "Cri", as a field cricket sings it: four short strokes of the wings, each louder than the one
  // before and falling a little in pitch, almost pure, with a trace of rasp and of open air.
  function chirp(at) {
    const pitch = 4800, strokes = 4, period = 0.036, length = 0.024;
    const tone = audio.createOscillator(), body = audio.createGain(), wings = audio.createBiquadFilter();
    const hiss = audio.createBufferSource(), song = audio.createGain(), air = audio.createConvolver(), far = audio.createGain();
    for (let stroke = 0; stroke < strokes; stroke++) {
      const start = at + stroke * period, loud = 0.5 * (0.35 + 0.65 * (stroke + 1) / strokes);
      tone.frequency.setValueAtTime(pitch * 1.03, start);
      tone.frequency.linearRampToValueAtTime(pitch * 0.96, start + length);
      song.gain.setValueAtTime(0, start);
      song.gain.linearRampToValueAtTime(loud, start + length * 0.35);
      song.gain.linearRampToValueAtTime(loud * 0.8, start + length * 0.65);
      song.gain.linearRampToValueAtTime(0, start + length);
    }
    body.gain.value = 0.8;
    hiss.buffer = rasp;
    wings.type = "bandpass";
    wings.frequency.value = pitch;
    wings.Q.value = 5;
    air.buffer = night;
    far.gain.value = 0.35;
    tone.connect(body).connect(song);
    hiss.connect(wings).connect(song);
    song.connect(audio.destination);
    song.connect(air).connect(far).connect(audio.destination);
    for (const source of [tone, hiss]) {
      source.start(at);
      source.stop(at + strokes * period);
    }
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
      // The signal is heard in silent mode too.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
      if (!audio) {
        audio = new AudioContext();
        rasp = noise(0);
        night = noise(7);
      }
      await audio.resume();
      for (const at of [0, 0.75, 1]) chirp(audio.currentTime + 0.05 + at);
      await signal();
    } finally {
      button.disabled = false;
    }
  });
}
